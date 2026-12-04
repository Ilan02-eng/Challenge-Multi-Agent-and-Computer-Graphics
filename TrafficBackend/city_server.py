



import os
from flask import Flask, request, jsonify
from flask_cors import CORS, cross_origin
from traffic_base.agent import *
from traffic_base.model import CityModel


number_agents = 10
width = 28
height = 28
cityModel = None
currentStep = 0



app = Flask("Traffic example")
cors = CORS(app, origins=["http://localhost"])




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


    cityModel = CityModel(number_agents)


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

@app.route("/getAgents", methods=["GET"])
@cross_origin()
def getAgents():
    global cityModel

    if request.method == "GET":



        try:
            agentCells = cityModel.grid.all_cells.select(
                lambda cell: any(isinstance(obj, Car) for obj in cell.agents)
            ).cells


            agents = [
                (cell.coordinate, agent)
                for cell in agentCells
                for agent in cell.agents
                if isinstance(agent, Car)
            ]


            agentPositions = [
                {
                    "id": str(a.unique_id),
                    "type": "predator" if isinstance(a, Predator) else "prey",
                    "x": coordinate[0], "y": 1, "z": coordinate[1],
                    "path": [
                        {"x": x, "y": 1, "z": z}
                        for x, z in getattr(a, "movement_path", [coordinate])
                    ],
                }
                for (coordinate, a) in agents
            ]


            for coordinate, agent in agents:
                agent.movement_path = [coordinate]

            return jsonify({"positions": agentPositions})
        except Exception as e:
            print(e)
            return jsonify({"message": "Error with the agent positions"}), 500



@app.route("/getObstacles", methods=["GET"])
@cross_origin()
def getObstacles():
    global cityModel

    if request.method == "GET":
        try:



            obstacleCells = cityModel.grid.all_cells.select(
                lambda cell: any(isinstance(obj, Obstacle) for obj in cell.agents)
            )


            agents = [
                (cell.coordinate, agent)
                for cell in obstacleCells
                for agent in cell.agents
                if isinstance(agent, Obstacle)
            ]


            obstaclePositions = [
                {"id": str(a.unique_id), "x": coordinate[0], "y": 1, "z": coordinate[1]}
                for (coordinate, a) in agents
            ]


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



@app.route("/update", methods=["GET"])
@cross_origin()
def updateModel():
    global currentStep, cityModel
    if request.method == "GET":
        try:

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


if __name__ == "__main__":

    host = os.environ.get("FLASK_HOST", "localhost")
    port = int(os.environ.get("FLASK_PORT", "8585"))
    debug = os.environ.get("FLASK_DEBUG", "true").lower() in ("1", "true", "yes")
    app.run(host=host, port=port, debug=debug)
