# Proof of Safety Evaluation

This document tracks precision and recall of the near-miss detector (`backend/scripts/evaluate.py`) against hand-labelled videos.

## Label CSV Format
```csv
video_path,event_time_s,zone_polygon_json
sample_data/clip1.mp4,12.5,"[[0.2,0.5],[0.8,0.5],[0.8,0.9],[0.2,0.9]]"
```

Run evaluation:
```bash
cd backend
python scripts/evaluate.py --csv path/to/labels.csv
```

## Measured Results

| Video / Dataset | Ground-Truth Events | True Positives | False Positives | False Negatives | Precision | Recall | Notes |
|---|---|---|---|---|---|---|---|
| *(No labelled videos evaluated yet)* | — | — | — | — | — | — | — |
