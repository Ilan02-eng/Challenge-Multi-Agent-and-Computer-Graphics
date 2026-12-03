import csv
import json
import urllib.request
from pathlib import Path

import numpy
from matplotlib import pyplot


API_URL = "http://localhost:8585"
SAMPLES = 100
DISTANCE_SCALE = 0.3
SMOOTHING_RADIUS = 3
SMOOTHING_SIGMA = 1.5
PROJECT_ROOT = Path(__file__).resolve().parent.parent
MAP_PATH = PROJECT_ROOT / "TrafficBackend" / "city_files" / "2025_base.txt"
OUTPUT_DIR = Path(__file__).resolve().parent / "output"


def get_json(path):
    with urllib.request.urlopen(API_URL + path, timeout=5) as response:
        return json.load(response)


def agent_positions():
    return {
        str(agent["id"]): (int(round(agent["x"])), int(round(agent["z"])))
        for agent in get_json("/getAgents")["positions"]
    }


def record_movement(previous, current, counts, rows):
    height, width = counts.shape
    walkable = {"^", "v", "<", ">", "S", "s"}
    for agent_id, (x, z) in current.items():
        if agent_id not in previous:
            continue
        old_x, old_z = previous[agent_id]
        dx, dz = x - old_x, z - old_z
        distance = abs(dx) + abs(dz)
        if distance == 0 or distance > 4:
            continue
        points = []
        for step in range(1, distance + 1):
            if abs(dx) >= abs(dz):
                point = (old_x + (1 if dx > 0 else -1) * min(step, abs(dx)), old_z)
                remaining = step - min(step, abs(dx))
                point = (point[0], old_z + (1 if dz > 0 else -1) * remaining)
            else:
                point = (old_x, old_z + (1 if dz > 0 else -1) * min(step, abs(dz)))
                remaining = step - min(step, abs(dz))
                point = (point[0] + (1 if dx > 0 else -1) * remaining, point[1])
            points.append(point)
        for px, pz in points:
            if 0 <= px < width and 0 <= pz < height:
                map_symbol = rows[height - pz - 1][px]
                if map_symbol in walkable:
                    counts[pz, px] += 1


def smooth_traffic(A):
    height, width = A.shape
    density = numpy.zeros_like(A, dtype=float)
    for dz in range(-SMOOTHING_RADIUS, SMOOTHING_RADIUS + 1):
        for dx in range(-SMOOTHING_RADIUS, SMOOTHING_RADIUS + 1):
            distance_squared = dx * dx + dz * dz
            if distance_squared > SMOOTHING_RADIUS * SMOOTHING_RADIUS:
                continue
            weight = numpy.exp(-distance_squared / (2 * SMOOTHING_SIGMA ** 2))
            source_z = slice(max(0, -dz), min(height, height - dz))
            source_x = slice(max(0, -dx), min(width, width - dx))
            target_z = slice(max(0, dz), min(height, height + dz))
            target_x = slice(max(0, dx), min(width, width + dx))
            density[target_z, target_x] += A[source_z, source_x] * weight
    return density


def draw_heatmap(density, rows):
    height, width = density.shape
    arrows = {"^": (0, 1), "v": (0, -1), "<": (-1, 0), ">": (1, 0)}
    figure, axes = pyplot.subplots(figsize=(12, 10), facecolor="white")
    axes.set_facecolor("#fbf8ef")

    for z in range(height):
        for x in range(width):
            symbol = rows[height - z - 1][x]
            if symbol in arrows:
                dx, dz = arrows[symbol]
                axes.plot([x, x + dx], [z, z + dz], color="#a99a7d", linewidth=7, solid_capstyle="round", zorder=1)
                axes.plot([x, x + dx], [z, z + dz], color="#f5e6c8", linewidth=4.5, solid_capstyle="round", zorder=2)
    positive_density = density[density > 0]
    upper_limit = numpy.percentile(positive_density, 98) if positive_density.size else 1
    heat = axes.imshow(
        density,
        origin="lower",
        cmap="YlOrRd",
        interpolation="bicubic",
        alpha=0.72,
        vmin=0,
        vmax=max(float(upper_limit), 1e-9),
        zorder=4,
    )
    axes.set_title("Traffic Density Heatmap", pad=12)
    axes.set_xlabel("X Coordinate")
    axes.set_ylabel("Z Coordinate")
    axes.set_xticks(numpy.arange(0, width, 5))
    axes.set_yticks(numpy.arange(0, height, 5))
    axes.set_xlim(-0.5, width - 0.5)
    axes.set_ylim(-0.5, height - 0.5)
    axes.set_aspect("equal")
    figure.colorbar(heat, ax=axes, label="Smoothed agent visits")
    figure.tight_layout()
    figure.savefig(OUTPUT_DIR / "traffic_heatmap.png", dpi=180)
    pyplot.close(figure)


def save_probability_matrix(P, height, width):
    coordinates = [f"({z},{x})" for z in range(height) for x in range(width)]
    with (OUTPUT_DIR / "probability_matrix.csv").open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["from \\ to"] + coordinates)
        for i in range(P.shape[0]):
            z, x = divmod(i, width)
            writer.writerow([f"({z},{x})"] + [f"{probability:.8f}" for probability in P[i]])


def main():
    rows = [line.rstrip("\r\n") for line in MAP_PATH.read_text(encoding="utf-8").splitlines() if line.strip()]
    height = len(rows)
    width = len(rows[0])
    A = numpy.zeros((height, width), dtype=int)

    previous = agent_positions()
    for sample in range(SAMPLES):
        if sample + 1 < SAMPLES:
            get_json("/update")
        current = agent_positions()
        record_movement(previous, current, A, rows)
        previous = current

    N = A.size
    D = numpy.zeros((N, N))
    S = numpy.zeros((N, N))

    for m in range(height):
        for n in range(width):
            i = numpy.ravel_multi_index([m, n], A.shape)
            for x in range(height):
                for y in range(width):
                    j = numpy.ravel_multi_index([x, y], A.shape)
                    D[i, j] = DISTANCE_SCALE * numpy.sqrt((m - x) ** 2 + (n - y) ** 2)
                    if (m, n) != (x, y) and abs(m - x) <= 1 and abs(n - y) <= 1:
                        S[i, j] = 1

    weights = numpy.zeros_like(D)
    mask = S == 1
    weights[mask] = 1 / D[mask]

    P = numpy.zeros_like(weights)
    for i in range(weights.shape[0]):
        total = weights[i].sum()
        if total > 0:
            P[i] = weights[i] / total

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    density = smooth_traffic(A)
    numpy.savetxt(OUTPUT_DIR / "traffic_heatmap.csv", density, delimiter=",", fmt="%.4f")
    save_probability_matrix(P, height, width)

    draw_heatmap(density, rows)

    print(f"Heatmap: {OUTPUT_DIR / 'traffic_heatmap.png'}")
    print(f"Traffic density CSV: {OUTPUT_DIR / 'traffic_heatmap.csv'}")
    print(f"Probability matrix: {OUTPUT_DIR / 'probability_matrix.csv'}")


if __name__ == "__main__":
    main()
