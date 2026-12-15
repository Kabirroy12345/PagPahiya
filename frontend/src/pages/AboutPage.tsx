export function AboutPage() {
  const planned = [
    {
      title: "Citizen Rewards & Recognition",
      desc: "Verified civic safety badges or municipal recognition for repeat reporters and confirmed fixes.",
    },
    {
      title: "WhatsApp & Phone Intake",
      desc: "Submit danger reports and receive status updates over WhatsApp or an IVR helpline without opening a browser.",
    },
    {
      title: "AI Category Suggestion",
      desc: "Suggest the hazard category automatically from the uploaded photo while keeping citizen confirmation.",
    },
    {
      title: "Offline Reporting Queue",
      desc: "Capture photos and GPS pins offline in low-connectivity areas and sync automatically when back online.",
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded p-6 space-y-3">
        <h1 className="text-2xl font-bold text-[#0B2A5B]">About PagPahiya</h1>
        <p className="text-sm text-[#1E293B] leading-relaxed">
          PagPahiya (<em>pag</em> = foot, <em>pahiya</em> = wheel) is built by team Safety-Wizards for the Road Safety Innovation Challenge &amp; Hackathon 2027 under the theme <strong>Protecting Two-Wheeler Riders and Pedestrians</strong>.
        </p>
        <p className="text-xs text-[#64748B]">
          Note for phone testing: browser GPS location and Screen Wake Lock require HTTPS or <code>localhost</code>.
        </p>
      </div>

      <section className="bg-white border border-[#E2E8F0] rounded p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#0B2A5B]">Planned Features (Future Phases)</h2>
          <span className="px-2.5 py-0.5 rounded bg-slate-100 border border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
            Planned
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {planned.map((item) => (
            <div key={item.title} className="p-4 rounded border border-[#E2E8F0] bg-[#F8FAFC] space-y-1">
              <div className="text-sm font-bold text-[#0B2A5B]">{item.title}</div>
              <p className="text-xs text-[#64748B]">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
