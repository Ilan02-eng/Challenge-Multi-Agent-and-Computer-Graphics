/*
 * Functions to connect to an external API to get the coordinates of agents
 *
 * Gilberto Echeverria
 * 2026-09-04
 */


'use strict';

import { Object3DProgram } from './object3d_multi_shader';
import { Scene } from '../libs/scene_multi_shader.js';

// Define the agent server URI
const agent_server_uri = "http://localhost:8585/";

// Initialize arrays to store agents and obstacles
export const agents: Object3DProgram[] = [];
export const obstacles: Object3DProgram[] = [];
export const trafficLights: Object3DProgram[] = [];
export const stats = {arrived: 0, eaten: 0, active: 0};
export const simSettings = {unlimited: false, predator: true};

export interface ContestAttemptDetails {
    year: number;
    classroom: number;
    name: string;
}

const staticAgentColor = [0.72, 0.75, 0.78, 1] as const;

// Define the data object to send to the server
const initData = {
    NAgents: 20,
    width: 28,
    height: 28
};


/* FUNCTIONS FOR THE INTERACTION WITH THE MESA SERVER */

/*
 * Initializes the agents model by sending a POST request to the agent server.
 */
export async function initAgentsModel(nAgents: number = initData.NAgents) {
    try {
        // Send a POST request to the agent server to initialize the model
        let response = await fetch(agent_server_uri + "init", {
            method: 'POST',
            headers: { 'Content-Type':'application/json' },
            body: JSON.stringify( {...initData, NAgents: nAgents})
        });

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON and log the message
            let result = await response.json();
            console.log(result.message);
            agents.splice(0);
            stats.arrived = 0;
            stats.eaten = 0;
            stats.active = 0;
            await sendSettings();
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

export async function sendSettings(){
    try {
        await fetch(agent_server_uri +"settings",{
            method: 'POST',
            headers: {'Content-Type' : 'application/json'},
            body : JSON.stringify(simSettings)
        });
    } catch (error){
        console.log(error);
    }
}

/*
 * Retrieves the current positions of all agents from the agent server.
 */
export async function getAgents(
    scene: Scene,
    name: string,
) {
    try {
        // Send a GET request to the agent server to retrieve the agent positions
        let response = await fetch(agent_server_uri + "getAgents");

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON
            let result = await response.json();

            // Log the agent positions
            //console.log("getAgents positions: ", result.positions)

                // Create new agents and add them to the agents array
            for (const agent of result.positions) {
                const modelName = agent.type === 'predator' ? 'shark' : 'fish';
                const currentIndex = agents.findIndex((object3d) => object3d.id == agent.id);
                const current_agent = currentIndex >= 0 ? agents[currentIndex] : undefined;
                    
                if (current_agent == undefined || current_agent.geometryName !== modelName){
                    const newAgent = scene.duplicateObject(name + agent.id, modelName, [1, 1, 1, 1]);
                    newAgent.id = agent.id;
                    newAgent.setPosition(agent.x, agent.y, agent.z);
                    newAgent.motionFrom = newAgent.posArray;
                    newAgent.motionTo = newAgent.posArray;
                    newAgent.motionElapsed = newAgent.motionDuration;
                    newAgent.swimPhase = (Number(agent.id) || agents.length) * 1.71;
                    if (current_agent) {
                        newAgent.transforms.rr.y = current_agent.transforms.rr.y;
                        newAgent.targetYaw = current_agent.targetYaw;
                    }
                        // Store the initial position
                    newAgent['oldPosArray'] = newAgent.posArray;
                    if (currentIndex >= 0) agents[currentIndex] = newAgent;
                    else agents.push(newAgent);
                } else {
                    const previousPosition = current_agent.motionTo;
                    const directionX = agent.x - previousPosition[0];
                    const directionZ = agent.z - previousPosition[2];
                    if (Math.hypot(directionX, directionZ) > 1e-4) {
                        // The fish and shark models are authored facing +X.
                        // These models face +X; M4.rotationY maps +X toward -Z
                        // for positive yaw, so negate the world-space heading.
                        current_agent.targetYaw = -Math.atan2(directionZ, directionX);
                    }
                    current_agent.motionFrom = current_agent.posArray;
                    current_agent.motionTo = new Float32Array([agent.x, agent.y, agent.z]);
                    current_agent.motionElapsed = 0;
                    current_agent.motionDuration = 1000;
                    current_agent.oldPosArray = current_agent.motionFrom;
                    current_agent.color = [1, 1, 1, 1];

                }
            }
            for (let i =agents.length -1; i>=0; i--){
                if(!result.positions.some((agent:any)=>agent.id ==agents[i].id)){
                    agents.splice(i,1);
                }
            }
            const coords = result.positions.map((a:any)=>a.x+","+a.z);
            console.log(coords.length - new Set(coords).size);
        }
        

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

export async function submitContestAttempt(details: ContestAttemptDetails) {
    const response = await fetch(agent_server_uri + 'validateAttempt', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(details),
    });
    const result = await response.json();
    if (!response.ok) {
        throw new Error(result.message ?? JSON.stringify(result.response ?? result));
    }
    return result;
}

export async function getTrafficLights(scene: Scene, name: string): Promise<void> {
    try {
        const response = await fetch(agent_server_uri + 'getTrafficLights');
        if (!response.ok) return;

        const result = await response.json();
        for (const light of result.positions) {
            let trafficLight = trafficLights.find((object3d) => object3d.id === light.id);
            if (!trafficLight) {
                trafficLight = scene.duplicateObject(name + light.id, 'lights', [1, 1, 1, 1]);
                trafficLight.id = light.id;
                trafficLights.push(trafficLight);
            }
            trafficLight.setPosition(light.x, 2, light.z);
            if (light.direction) {
                const approach = {
                    Right: [1, 0], Left: [-1, 0], Up: [0, 1], Down: [0, -1],
                }[light.direction as 'Right' | 'Left' | 'Up' | 'Down'];
                if (approach) {
                    trafficLight.targetYaw = Math.atan2(approach[0], approach[1]);
                }
            }
            trafficLight.color = light.state
                ? [0.1, 0.95, 0.2, 1]
                : [1, 0.06, 0.04, 1];
        }
    } catch (error) {
        console.log(error);
    }
}

/*
 * Retrieves the current positions of all obstacles from the agent server.
 */
export async function getObstacles(
    scene: Scene,
    name: string,
) {
    try {
        // Send a GET request to the agent server to retrieve the obstacle positions
        let response = await fetch(agent_server_uri + "getObstacles");

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON
            let result = await response.json();

            // Create new obstacles and add them to the obstacles array
            for (const obstacle of result.positions) {
                const newObstacle = scene.duplicateObject(name + obstacle.id, name, [...staticAgentColor]);
                newObstacle.id = obstacle.id;
                newObstacle.setPosition(obstacle.x, obstacle.y, obstacle.z);
                obstacles.push(newObstacle);
            }
            // Log the obstacles array
            //console.log("Obstacles:", obstacles);
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

/*
 * Updates the agent positions by sending a request to the agent server.
 */
export async function update(
    scene: Scene,
    name: string,
) {
    try {
        // Send a request to the agent server to update the agent positions
        let response = await fetch(agent_server_uri + "update");

        // Check if the response was successful
        if (response.ok) {
            const result = await response.json();
            stats.arrived = Number(result.arrived ?? 0);
            stats.eaten = Number(result.eaten ?? 0);
            stats.active =result.active;
            // Retrieve the updated agent positions
            await Promise.all([getAgents(scene, name), getTrafficLights(scene, name)]);
            // Log a message indicating that the agents have been updated
            //console.log("Updated agents");
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}
