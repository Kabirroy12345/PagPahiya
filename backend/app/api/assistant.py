from datetime import datetime, timezone
import re
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.api.deps import device_rate_limit_key, ip_rate_limit_key, limiter
from app.api.public import CATEGORY_LABELS, STATUS_LABELS
from app.core.database import get_db
from app.models import Agency, Case, Place, Roadwork
from app.services.geo import CLOSED_STATUSES

router = APIRouter(tags=["assistant"])

CASE_ID_RE = re.compile(r"PP-CASE-\d{1,6}", re.IGNORECASE)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=500)
    lang: str = Field(default="en", pattern="^(en|hi)$")


class ChatAction(BaseModel):
    label: str
    to: str


class ChatCaseRef(BaseModel):
    public_id: str
    title: str
    status: str
    priority_band: str
    priority_score: float


class ChatResponse(BaseModel):
    reply: str
    lang: str
    cases: List[ChatCaseRef] = Field(default_factory=list)
    actions: List[ChatAction] = Field(default_factory=list)
    suggestions: List[str] = Field(default_factory=list)


def _to_ref(c: Case) -> ChatCaseRef:
    return ChatCaseRef(
        public_id=c.public_id,
        title=c.title,
        status=c.status,
        priority_band=c.priority_band,
        priority_score=round(float(c.priority_score), 1),
    )


def _ensure_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


@router.post("/assistant/chat", response_model=ChatResponse)
@limiter.limit("40/minute", key_func=ip_rate_limit_key)
@limiter.limit("40/minute", key_func=device_rate_limit_key)
def assistant_chat(
    request: Request,
    body: ChatRequest,
    db: Session = Depends(get_db),
) -> ChatResponse:
    text = body.message.strip()
    lower = text.lower()
    hi = body.lang == "hi"
    now = datetime.now(timezone.utc)

    default_suggestions = (
        [
            "उच्च प्राथमिकता वाले खतरे दिखाएं",
            "स्कूल ज़ोन की स्थिति",
            "अंधेरे क्षेत्र (Dark Spots)",
            "विभाग स्कोरकार्ड",
            "प्रूफ़ ऑफ़ सेफ्टी क्या है?",
        ]
        if hi
        else [
            "Show high priority hazards",
            "School zone safety status",
            "Active dark spots",
            "Agency scorecard summary",
            "How does Proof of Safety work?",
        ]
    )

    # 1) Exact Case ID lookup (e.g. PP-CASE-0021)
    m_case = CASE_ID_RE.search(text)
    if m_case:
        pub_id = m_case.group(0).upper()
        case = db.query(Case).filter(Case.public_id == pub_id).first()
        if not case:
            return ChatResponse(
                reply=(
                    f"केस {pub_id} डेटाबेस में नहीं मिला। कृपया केस आईडी दोबारा जांचें या लाइव मैप पर खोजें।"
                    if hi
                    else f"Case {pub_id} was not found in the database. Double-check the ID or search on the Live Map."
                ),
                lang=body.lang,
                actions=[ChatAction(label="Open Live Map", to="/map")],
                suggestions=default_suggestions,
            )
        ag_name = case.agency.name if case.agency else ("अनिर्धारित" if hi else "Unassigned")
        status_lbl = STATUS_LABELS.get(case.status, case.status)
        cat_lbl = CATEGORY_LABELS.get(case.category, case.category)
        reply = (
            f"{case.public_id} ({cat_lbl}) — \"{case.title}\". "
            f"वर्तमान स्थिति: {status_lbl}, प्राथमिकता: {case.priority_band.upper()} ({round(case.priority_score)}), "
            f"ज़िम्मेदार विभाग: {ag_name}।"
            if hi
            else f"{case.public_id} ({cat_lbl}) — \"{case.title}\". "
            f"Status: {status_lbl} | Priority: {case.priority_band.upper()} ({round(case.priority_score)}) | "
            f"Assigned agency: {ag_name}."
        )
        return ChatResponse(
            reply=reply,
            lang=body.lang,
            cases=[_to_ref(case)],
            actions=[
                ChatAction(label=f"Open {case.public_id}", to=f"/cases/{case.public_id}"),
                ChatAction(label="Track a Code", to="/track"),
            ],
            suggestions=default_suggestions,
        )

    # 2) Dark spots / poor lighting
    if any(k in lower for k in ("dark", "light", "night", "अंधेर", "लाइट", "रात")):
        dark_cases = (
            db.query(Case)
            .filter(Case.category == "poor_lighting", ~Case.status.in_(CLOSED_STATUSES))
            .order_by(desc(Case.priority_score))
            .limit(4)
            .all()
        )
        total_dark = (
            db.query(Case)
            .filter(Case.category == "poor_lighting", ~Case.status.in_(CLOSED_STATUSES))
            .count()
        )
        reply = (
            f"वर्तमान में {total_dark} सक्रिय अंधेरे क्षेत्र (Dark Spots) दर्ज हैं। शाम 6 बजे के बाद राइड मोड इन्हें प्राथमिकता से बोलकर चेतावनी देता है।"
            if hi
            else f"There are currently {total_dark} active unlit Dark Spots logged. After sunset (IST), Ride Mode boosts spoken warnings for these stretches."
        )
        return ChatResponse(
            reply=reply,
            lang=body.lang,
            cases=[_to_ref(c) for c in dark_cases],
            actions=[
                ChatAction(label="Filter Dark Spots on Map", to="/map"),
                ChatAction(label="Launch Ride Mode", to="/ride"),
            ],
            suggestions=default_suggestions,
        )

    # 3) School safety zones
    if any(k in lower for k in ("school", "student", "child", "kid", "स्कूल", "बच्च")):
        schools = db.query(Place).filter(Place.type == "school").order_by(Place.name).all()
        school_names = ", ".join(s.name for s in schools[:4]) if schools else "None"
        crossing_cases = (
            db.query(Case)
            .filter(
                Case.category.in_(["missing_crossing", "faded_crossing", "blocked_footpath", "unsafe_junction"]),
                ~Case.status.in_(CLOSED_STATUSES),
            )
            .order_by(desc(Case.priority_score))
            .limit(3)
            .all()
        )
        reply = (
            f"पगपहिया {len(schools)} पंजीकृत स्कूलों ({school_names}) के 200 मीटर दायरे की निगरानी कर रहा है। नीचे प्रमुख पैदल/क्रॉसिंग खतरे हैं:"
            if hi
            else f"PagPahiya actively monitors 200 m safety perimeters around {len(schools)} registered school(s): {school_names}. Top pedestrian/crossing hazards right now:"
        )
        return ChatResponse(
            reply=reply,
            lang=body.lang,
            cases=[_to_ref(c) for c in crossing_cases],
            actions=[
                ChatAction(label="Open School Zones", to="/schools"),
                ChatAction(label="Run Walk Check", to="/walk"),
            ],
            suggestions=default_suggestions,
        )

    # 4) Agency scorecard / overdue / accountability
    if any(k in lower for k in ("scorecard", "agency", "overdue", "sla", "pwd", "nhai", "municipal", "स्कोर", "विभाग", "समयसीमा")):
        agencies = db.query(Agency).order_by(Agency.name).all()
        all_cases = db.query(Case).all()
        open_c = sum(1 for c in all_cases if c.status not in CLOSED_STATUSES)
        overdue_c = sum(
            1
            for c in all_cases
            if c.status in {"assigned", "in_progress", "reopened"}
            and c.due_at is not None
            and now > _ensure_utc(c.due_at)
        )
        verified_c = sum(1 for c in all_cases if c.status == "verified_closed")
        overdue_list = [
            c
            for c in all_cases
            if c.status in {"assigned", "in_progress", "reopened"}
            and c.due_at is not None
            and now > _ensure_utc(c.due_at)
        ]
        overdue_list.sort(key=lambda x: x.priority_score, reverse=True)
        reply = (
            f"कुल {len(agencies)} सड़क विभागों में {open_c} सक्रिय खतरे, {overdue_c} समयसीमा पार (Overdue), और {verified_c} सत्यापित बंद मामले हैं।"
            if hi
            else f"Across {len(agencies)} road agencies: {open_c} open hazards, {overdue_c} overdue SLA cases (auto-escalating), and {verified_c} verified safe closures."
        )
        return ChatResponse(
            reply=reply,
            lang=body.lang,
            cases=[_to_ref(c) for c in overdue_list[:3]],
            actions=[
                ChatAction(label="View Public Scorecard", to="/scorecard"),
                ChatAction(label="Inspect Map", to="/map"),
            ],
            suggestions=default_suggestions,
        )

    # 5) Proof of Safety / PET / how it works
    if any(k in lower for k in ("proof", "pet", "video", "close", "verify", "प्रूफ", "प्रमाण", "वीडियो", "बंद")):
        still_risky = (
            db.query(Case)
            .filter(Case.status.in_(["repaired_still_risky", "verified_closed", "not_enough_data"]))
            .order_by(desc(Case.priority_score))
            .limit(3)
            .all()
        )
        reply = (
            "प्रूफ़ ऑफ़ सेफ्टी नियम: गंभीर खतरा केवल मरम्मत की फोटो से बंद नहीं होता। बंद करने के लिए (1) ज़मीन पर नागरिक पुष्टि और (2) मरम्मत के बाद वीडियो में नियर-मिस दर (PET ≤ 1.5s) में ≥ 30% कमी दोनों ज़रूरी हैं।"
            if hi
            else "Proof of Safety Rule: High-risk hazards never close from a repair photo alone. Closure requires BOTH (1) citizen on-ground confirmation and (2) ≥ 30% reduction in measured near-miss rate (PET ≤ 1.5 s) across before/after crossing videos."
        )
        return ChatResponse(
            reply=reply,
            lang=body.lang,
            cases=[_to_ref(c) for c in still_risky],
            actions=[
                ChatAction(label="Track a Report", to="/track"),
                ChatAction(label="About PagPahiya", to="/about"),
            ],
            suggestions=default_suggestions,
        )

    # 6) Ride mode / helmet / voice warnings / roadworks
    if any(k in lower for k in ("ride", "helmet", "voice", "roadwork", "rider", "bike", "राइड", "हेलमेट", "बाइक")):
        active_works = (
            db.query(Roadwork)
            .filter(Roadwork.active.is_(True), Roadwork.start_date <= now, Roadwork.end_date >= now)
            .count()
        )
        open_total = db.query(Case).filter(~Case.status.in_(CLOSED_STATUSES)).count()
        reply = (
            f"राइड मोड में अभी {open_total} सक्रिय खतरे और {active_works} सक्रिय सड़क कार्य लोड हैं। हेलमेट चेकलिस्ट पूरी करें और 150 मीटर पहले हिंदी/अंग्रेज़ी में बोलकर चेतावनी पाएं।"
            if hi
            else f"Ride Mode monitors {open_total} live hazards and {active_works} active roadwork zone(s). Complete the helmet checklist to unlock 150 m spoken directional radar warnings and live map tracking."
        )
        return ChatResponse(
            reply=reply,
            lang=body.lang,
            actions=[
                ChatAction(label="Launch Ride Mode HUD", to="/ride"),
                ChatAction(label="View Live Map", to="/map"),
            ],
            suggestions=default_suggestions,
        )

    # 7) Report a hazard / how to report / pothole / crossing
    if any(k in lower for k in ("report", "pothole", "footpath", "crossing", "submit", "रिपोर्ट", "गड्ढा", "फुटपाथ")):
        high_cases = (
            db.query(Case)
            .filter(Case.priority_band == "high", ~Case.status.in_(CLOSED_STATUSES))
            .order_by(desc(Case.priority_score))
            .limit(3)
            .all()
        )
        reply = (
            "आप बिना लॉगिन के 30 सेकंड में खतरा रिपोर्ट कर सकते हैं—श्रेणी चुनें, फोटो जोड़ें (चेहरे और नंबर प्लेट स्वतः ब्लर होते हैं), और मैप पर पिन लगाएं। आपको निजी ट्रैकिंग कोड (PP-TRK-...) मिलेगा।"
            if hi
            else "You can report any road hazard in ~30 seconds with no account: pick a category, attach up to 3 photos (EXIF stripped & privacy-reviewed), pin the exact spot, and receive a private PP-TRK tracking code."
        )
        return ChatResponse(
            reply=reply,
            lang=body.lang,
            cases=[_to_ref(c) for c in high_cases],
            actions=[
                ChatAction(label="Report a Danger Now", to="/report"),
                ChatAction(label="Check Nearby on Map", to="/map"),
            ],
            suggestions=default_suggestions,
        )

    # 8) High priority / live status / fallback with real DB stats + keyword match
    kw_matches = (
        db.query(Case)
        .filter(
            (Case.title.ilike(f"%{text}%")) | (Case.address_note.ilike(f"%{text}%"))
        )
        .order_by(desc(Case.priority_score))
        .limit(3)
        .all()
        if len(text) >= 3
        else []
    )
    if kw_matches:
        reply = (
            f"\"{text}\" से जुड़े {len(kw_matches)} लाइव मामले मिले:"
            if hi
            else f"Found {len(kw_matches)} matching live case(s) for \"{text}\":"
        )
        return ChatResponse(
            reply=reply,
            lang=body.lang,
            cases=[_to_ref(c) for c in kw_matches],
            actions=[ChatAction(label="Search on Live Map", to="/map")],
            suggestions=default_suggestions,
        )

    top_high = (
        db.query(Case)
        .filter(Case.priority_band == "high", ~Case.status.in_(CLOSED_STATUSES))
        .order_by(desc(Case.priority_score))
        .limit(3)
        .all()
    )
    total_cases = db.query(Case).count()
    open_cases = db.query(Case).filter(~Case.status.in_(CLOSED_STATUSES)).count()
    verified_closed = db.query(Case).filter(Case.status == "verified_closed").count()

    reply = (
        f"नमस्ते! मैं पगपहिया मित्र हूँ। अभी वार्ड में कुल {total_cases} मामले हैं—{open_cases} सक्रिय खतरे और {verified_closed} सत्यापित बंद। नीचे सबसे उच्च प्राथमिकता वाले खतरे हैं, या कोई केस आईडी (जैसे PP-CASE-0021) पूछें:"
        if hi
        else f"Hi! I'm PagPahiya Mitra, connected live to the ward database. Right now there are {total_cases} total cases ({open_cases} open hazards, {verified_closed} verified safe). Here are the top high-priority spots—or ask me about any PP-CASE ID, school zones, dark spots, or agency scorecards:"
    )
    return ChatResponse(
        reply=reply,
        lang=body.lang,
        cases=[_to_ref(c) for c in top_high],
        actions=[
            ChatAction(label="Report a Danger", to="/report"),
            ChatAction(label="Open Live Map", to="/map"),
            ChatAction(label="Agency Scorecard", to="/scorecard"),
        ],
        suggestions=default_suggestions,
    )
