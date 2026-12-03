# Traffic Analysis

This script uses NumPy to collect agent positions, create a traffic-density heatmap, and calculate the movement probability matrix using the `A`, `D`, `S`, weights, and `P` logic from the example.

Install the requirements and run it from the project root with the backend running and the simulation open:

```bash
python -m pip install -r TrafficAnalysis/requirements.txt
python TrafficAnalysis/traffic_analysis.py
```

The script collects 100 samples. It calls `/update` between samples, so the simulation advances while data is collected.

Results are saved in `TrafficAnalysis/output`:

- `traffic_heatmap.png`
- `traffic_heatmap.csv`
- `probability_matrix.csv`

The script stores the smoothed density per cell in `traffic_heatmap.csv`. It derives that density from observed agent visits in `A` and spreads each visit over nearby cells to make traffic patterns readable throughout the map. Agents passing through traffic signals contribute to the density; signal icons are not drawn.

`D` stores Euclidean distances, `S` marks the eight neighboring cells, and `P` normalizes inverse-distance weights row by row. In `probability_matrix.csv`, each row is the current cell and each column is a possible next cell. The value is the probability of moving between them. Labels `(z,x)` identify cells.

The PNG keeps the map's street layout visible beneath the traffic-density layer. Plot titles and labels are in English.
