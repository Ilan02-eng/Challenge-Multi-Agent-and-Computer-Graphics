# TC2008B. Sistemas Multiagentes y Gráficas Computacionales
# Python flask server to interact with webGL.
# Octavio Navarro. 2024

import os
import requests
from flask import Flask, request, jsonify
from flask_cors import CORS, cross_origin
from traffic_base.agent import *
from traffic_base.model import CityModel

# Size of the board:
number_agents = 10
width = 28
height = 28
cityModel = None
currentStep = 0
CONTEST_API_URL = os.environ.get(
    "CONTEST_API_URL", "http://localhost:5000/api/validate_attempt"
)

# This application will be used to interact with WebGL
app = Flask("Traffic example")
cors = CORS(app, origins=["http://localhost"])


# This route will be used to send the parameters of the simulation to the server.
# The servers expects a POST request with the parameters in a.json.
@app.route("/init", methods=["GET", "POST"])
@cross_origin()
def initModel():
    global currentStep, cityModel, number_agents, width, height

    if request.method == "POST":
        try:
            number_agents = int(request.json.get("NAgents"))
            width = int(request.json.get("width"))
            height = int(request.json.get("height"))
            currentStep = 0

        except Exception as e:
            print(e)
            return jsonify({"message": "Error initializing the model"}), 500

    print(f"Model parameters:{number_agents, width, height}")

    # Create the model using the parameters sent by the application
    cityModel = CityModel(number_agents)

    # Return a message to saying that the model was created successfully
    return jsonify(
        {"message": f"Parameters recieved, model initiated.\nSize: {width}x{height}"}
    )
@app.route("/settings", methods=["POST"])
@cross_origin()
def setSettings():
    global cityModel
    try:
        cityModel.unlimited = bool(request.json.get("unlimited"))
        cityModel.set_predator (bool(request.json.get("predator")))
        return jsonify({"message":"Settings updated."})
    except Exception as e:
        print (e)
        return jsonify({"message":"Error with the settings"}), 500
# This route will be used to get the positions of the agents
@app.route("/getAgents", methods=["GET"])
@cross_origin()
def getAgents():
    global cityModel

    if request.method == "GET":
        # Get the positions of the agents and return them to WebGL in JSON.json.t.
        # Note that the positions are sent as a list of dictionaries, where each dictionary has the id and position of an agent.
        # The y coordinate is set to 1, since the agents are in a 3D world. The z coordinate corresponds to the row (y coordinate) of the grid in mesa.
        try:
            agentCells = cityModel.grid.all_cells.select(
                lambda cell: any(isinstance(obj, Car) for obj in cell.agents)
            ).cells
            # print(f"CELLS: {agentCells}")

            agents = [
                (cell.coordinate, agent)
                for cell in agentCells
                for agent in cell.agents
                if isinstance(agent, Car)
            ]
            # print(f"AGENTS: {agents}")

            agentPositions = [
                {
                    "id": str(a.unique_id),
                    "type": "predator" if isinstance(a, Predator) else "prey",
                    "x": coordinate[0], "y": 1, "z": coordinate[1],
                }
                for (coordinate, a) in agents
            ]
            # print(f"AGENT POSITIONS: {agentPositions}")

            return jsonify({"positions": agentPositions})
        except Exception as e:
            print(e)
            return jsonify({"message": "Error with the agent positions"}), 500


# This route will be used to get the positions of the obstacles
@app.route("/getObstacles", methods=["GET"])
@cross_origin()
def getObstacles():
    global cityModel

    if request.method == "GET":
        try:
            # Get the positions of the obstacles and return them to WebGL in JSON.json.t.
            # Same as before, the positions are sent as a list of dictionaries, where each dictionary has the id and position of an obstacle.

            obstacleCells = cityModel.grid.all_cells.select(
                lambda cell: any(isinstance(obj, Obstacle) for obj in cell.agents)
            )
            # print(f"CELLS: {agentCells}")

            agents = [
                (cell.coordinate, agent)
                for cell in obstacleCells
                for agent in cell.agents
                if isinstance(agent, Obstacle)
            ]
            # print(f"AGENTS: {agents}")

            obstaclePositions = [
                {"id": str(a.unique_id), "x": coordinate[0], "y": 1, "z": coordinate[1]}
                for (coordinate, a) in agents
            ]
            # print(f"OBSTACLE POSITIONS: {obstaclePositions}")

            return jsonify({"positions": obstaclePositions})
        except Exception as e:
            print(e)
            return jsonify({"message": "Error with obstacle positions"}), 500


@app.route("/getTrafficLights", methods=["GET"])
@cross_origin()
def getTrafficLights():
    global cityModel

    try:
        lightCells = cityModel.grid.all_cells.select(
            lambda cell: any(isinstance(obj, Traffic_Light) for obj in cell.agents)
        )
        positions = [
            {
                "id": str(light.unique_id),
                "state": light.state,
                "x": coordinate[0],
                "y": 1,
                "z": coordinate[1],
                # A signal faces the direction from which cars approach it.
                # Read the directed road on the neighboring cell that enters
                # this light, so the frontend can orient the squid correctly.
                "direction": next((
                    road.direction
                    for dx, dy, entering_direction in [
                        (-1, 0, "Right"), (1, 0, "Left"),
                        (0, -1, "Up"), (0, 1, "Down"),
                    ]
                    for nx, ny in [(coordinate[0] + dx, coordinate[1] + dy)]
                    if 0 <= nx < cityModel.width and 0 <= ny < cityModel.height
                    for road in cityModel.grid[(nx, ny)].agents
                    if isinstance(road, Road) and road.direction == entering_direction
                ), None),
            }
            for cell in lightCells
            for coordinate in [cell.coordinate]
            for light in cell.agents
            if isinstance(light, Traffic_Light)
        ]
        return jsonify({"positions": positions})
    except Exception as e:
        print(e)
        return jsonify({"message": "Error with the traffic light positions"}), 500


# This route will be used to update the model
@app.route("/update", methods=["GET"])
@cross_origin()
def updateModel():
    global currentStep, cityModel
    if request.method == "GET":
        try:
            # Update the model and return a message to WebGL saying that the model was updated successfully
            cityModel.step()
            currentStep += 1
            return jsonify(
                {
                    "message": f"Model updated to step {currentStep}.",
                    "currentStep": currentStep,
                    "arrived": cityModel.prey_arrived,
                    "eaten": cityModel.prey_eaten,
                    "active": cityModel.prey_created,
                }
            )
        except Exception as e:
            print(e)
            return jsonify({"message": "Error during step."}), 500


@app.route("/validateAttempt", methods=["POST"])
@cross_origin()
def validateAttempt():
    global cityModel

    if cityModel is None:
        return jsonify({"message": "Initialize the simulation before submitting."}), 409

    details = request.get_json(silent=True) or {}
    try:
        year = int(details["year"])
        classroom = int(details["classroom"])
        name = str(details["name"]).strip()
        if not name:
            raise ValueError("Team name cannot be empty.")
    except (KeyError, TypeError, ValueError) as error:
        return jsonify({"message": f"Invalid contest details: {error}"}), 400

    payload = {
        "year": year,
        "classroom": classroom,
        "name": name,
        "current_cars": cityModel.prey_created,
        "total_arrived": cityModel.prey_arrived,
        "total_spawned": cityModel.prey_created + cityModel.prey_arrived + cityModel.prey_eaten,
    }

    try:
        response = requests.post(CONTEST_API_URL, json=payload, timeout=10)
    except requests.RequestException as error:
        return jsonify({"message": f"Could not reach contest API: {error}", "payload": payload}), 502

    try:
        contest_response = response.json()
    except ValueError:
        contest_response = {"message": response.text}

    return jsonify({
        "submitted": response.ok,
        "status_code": response.status_code,
        "payload": payload,
        "response": contest_response,
    }), response.status_code


if __name__ == "__main__":
    # Run the flask server in port 8585
    host = os.environ.get("FLASK_HOST", "localhost")
    port = int(os.environ.get("FLASK_PORT", "8585"))
    debug = os.environ.get("FLASK_DEBUG", "true").lower() in ("1", "true", "yes")
    app.run(host=host, port=port, debug=debug)
