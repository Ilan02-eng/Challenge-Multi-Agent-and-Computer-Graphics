





'use strict';

import { Object3DProgram } from './object3d_multi_shader';
import { Scene } from '../libs/scene_multi_shader.js';


const agent_server_uri = "http://localhost:8585/";


export const agents: Object3DProgram[] = [];
export const obstacles: Object3DProgram[] = [];
export const trafficLights: Object3DProgram[] = [];
export const stats = {arrived: 0, eaten: 0, active: 0};
export const simSettings = {unlimited: false, predator: true};

const staticAgentColor = [0.72, 0.75, 0.78, 1] as const;


const initData = {
    NAgents: 20,
    width: 28,
    height: 28
};







export async function initAgentsModel(nAgents: number = initData.NAgents) {
    try {

        let response = await fetch(agent_server_uri + "init", {
            method: 'POST',
            headers: { 'Content-Type':'application/json' },
            body: JSON.stringify( {...initData, NAgents: nAgents})
        });


        if (response.ok) {

            let result = await response.json();
            console.log(result.message);
            agents.splice(0);
            stats.arrived = 0;
            stats.eaten = 0;
            stats.active = 0;
            await sendSettings();
        }

    } catch (error) {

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




export async function getAgents(
    scene: Scene,
    name: string,
    updateDelayMs: number = 200,
) {
    try {

        let response = await fetch(agent_server_uri + "getAgents");


        if (response.ok) {

            let result = await response.json();





            for (const agent of result.positions) {
                const modelName = agent.type === 'predator' ? 'shark' : 'fish';
                const currentIndex = agents.findIndex((object3d) => object3d.id == agent.id);
                const current_agent = currentIndex >= 0 ? agents[currentIndex] : undefined;

                if (current_agent == undefined || current_agent.geometryName !== modelName){
                    const newAgent = scene.duplicateObject(name + agent.id, modelName, [1, 1, 1, 1]);
                    newAgent.id = agent.id;
                    newAgent.setPosition(agent.x, agent.y, agent.z);
                    newAgent.motionTo = newAgent.posArray;
                    newAgent.motionQueue = [];
                    newAgent.motionSegmentElapsed = 0;
                    if (current_agent) {
                        newAgent.transforms.rr.y = current_agent.transforms.rr.y;
                        newAgent.targetYaw = current_agent.targetYaw;
                    }
                    if (currentIndex >= 0) agents[currentIndex] = newAgent;
                    else agents.push(newAgent);
                } else {
                    const reportedPath = Array.isArray(agent.path)
                        ? agent.path
                        : [{x: agent.x, y: agent.y, z: agent.z}];
                    const destinations = Array.isArray(agent.path) && agent.path.length > 0
                        ? reportedPath.slice(1)
                        : reportedPath;
                    const segmentDuration = updateDelayMs / Math.max(destinations.length, 1);
                    const lastSegment = current_agent.motionQueue[current_agent.motionQueue.length - 1];
                    let from = lastSegment ? lastSegment.position : current_agent.motionTo;
                    let fromYaw = lastSegment ? lastSegment.targetYaw : current_agent.transforms.rr.y;
                    for (const point of destinations) {
                        const directionX = point.x - from[0];
                        const directionZ = point.z - from[2];
                        const targetYaw = Math.hypot(directionX, directionZ) > 1e-4
                            ? -Math.atan2(directionZ, directionX)
                            : fromYaw;
                        const position = new Float32Array([point.x, point.y, point.z]);
                        current_agent.motionQueue.push({
                            from,
                            position,
                            duration: Math.max(segmentDuration, 16),
                            fromYaw,
                            targetYaw,
                        });
                        from = position;
                        fromYaw = targetYaw;
                        current_agent.targetYaw = targetYaw;
                    }
                    current_agent.motionTo = new Float32Array([agent.x, agent.y, agent.z]);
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




export async function getObstacles(
    scene: Scene,
    name: string,
) {
    try {

        let response = await fetch(agent_server_uri + "getObstacles");


        if (response.ok) {

            let result = await response.json();


            for (const obstacle of result.positions) {
                const newObstacle = scene.duplicateObject(name + obstacle.id, name, [...staticAgentColor]);
                newObstacle.id = obstacle.id;
                newObstacle.setPosition(obstacle.x, obstacle.y, obstacle.z);
                obstacles.push(newObstacle);
            }


        }

    } catch (error) {

        console.log(error);
    }
}




export async function update(
    scene: Scene,
    name: string,
    updateDelayMs: number = 200,
) {
    try {

        let response = await fetch(agent_server_uri + "update");


        if (response.ok) {
            const result = await response.json();
            stats.arrived = Number(result.arrived ?? 0);
            stats.eaten = Number(result.eaten ?? 0);
            stats.active =result.active;

            await Promise.all([getAgents(scene, name, updateDelayMs), getTrafficLights(scene, name)]);


        }

    } catch (error) {

        console.log(error);
    }
}
