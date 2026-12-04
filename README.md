# Challenge-Multi-Agent-and-Computer-Graphics

| Name | Student ID |
| --- | --- |
| Aixa Elenka Mendoza Filisola | A01782727 |
| Ilan Hanenberg Wasserman | A01787440 |

## Table of contents

- [Project Overview](#project-overview)
- [Requirements](#requirements)
- [Run the Simulation with Docker](#run-the-simulation-with-docker)
- [Traffic Analysis](#traffic-analysis)
- [AI Use Declaration](#ai-use-declaration)

## Project Description
This project is a simulation of the movement of multiple agents in a 3D enviornment. Each agent is assigned an individual target at random and must navigate towards it.

This project combines two areas:
- Agent systems
- Computer graphics

## Requirements

- Docker Desktop with Docker Compose.
- A web browser.
- Python 3 with `pip` to run TrafficAnalysis.

Docker installs the frontend and backend dependencies during the image build. A separate Node.js or backend Python installation on the host is not required to run the simulation.

TrafficAnalysis runs on the host and requires NumPy and Matplotlib. Install them with:

```bash
python3 -m pip install -r TrafficAnalysis/requirements.txt
```

## Run the Simulation with Docker

From the project root, build and start the frontend and backend:

```bash
docker compose up --build
```

Open the simulation in a browser at:

```text
http://localhost:5173
```

The backend API is available at `http://localhost:8585`. To stop the services, press **Ctrl+C** in the terminal running Docker Compose. You can also stop and remove the containers from the project root with:

```bash
docker compose down
```

Docker installs the frontend and backend dependencies during the image build.

## Traffic Analysis

Keep Docker running and open the simulation at `http://localhost:5173`. From the project root, install the required packages and run the script:

```bash
python3 -m pip install -r TrafficAnalysis/requirements.txt
python3 TrafficAnalysis/traffic_analysis.py
```

## AI Use Declaration

Generative AI tools were used to assist with this project. The project authors are responsible for reviewing the final implementation and results and for following the course rules on acknowledging AI assistance.

AI was used for:
- Generating the 3D models used in the simulation graphics.
- Error correction, syntax review, and debugging.
- Docker configuration.
- LIL-GUI editing.
- Optimizing the simulation's animations.
- Implementation and use of libraries.
- Lightning implementations.

Example prompts:
- `<Generate a realistic 3D model of a shark, clownfish, algae and an anemone. Provide each model only as .obj and .mtl files.>`
- `<Generate the .mtl. and .obj files of a sphere.>`
- `<How can I update my program so it works with Docker?>`
- `<What are the main functions of NetworkX, and how can I use this library with the algorithm of A*.>`
- `<Can you find any sintax errors in this code and correct them?>`
- `<How can I make a lil-gui display a value without allowing user input?>`
- `<How may I add a label to a lil-gui field without renaming the property?>`
- `<How can I add a checkbox in a lil-gui interface?>`
- `<How can I make the animation of an agent turning a corner more smoothly?>`
- `<How can I add the specular light without making the enviroment so dark?>`
- `<Can you help me debug and find any errors in this function?>`
