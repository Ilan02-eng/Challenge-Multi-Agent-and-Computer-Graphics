/*
 * Drawing multiple objects to represent the agents from the Python server
 * Using the custom Object3D class.
 *
 * The scene uses low-poly sea-life models for moving agents and grey cubes for
 * static obstacles.

 */


'use strict';

import * as twgl from 'twgl-base.js';
import GUI from 'lil-gui';
import { M4, type Mat4, type Vec3 } from '../libs/3d-lib';
import { Scene } from '../libs/scene_multi_shader.js';
import { Object3DProgram } from '../libs/object3d_multi_shader.ts';
import { Camera3D } from '../libs/camera3d.ts';
import { Light3D } from '../libs/light3d.ts';
import { cubeFaceColors } from '../libs/shapes.ts';
import { ObjLoader } from '../libs/obj_loader.ts';


// Functions and arrays for the communication with the API
import { agents, trafficLights, initAgentsModel,
         update, getAgents, getTrafficLights, submitContestAttempt, stats,simSettings,sendSettings} from '../libs/api_connection.js';

// Define the shader code, using GLSL 3.00
import vsPhongGLSL from '../assets/shaders/vs_phong.glsl?raw';
import fsPhongGLSL from '../assets/shaders/fs_phong.glsl?raw';
import fishObj from '../assets/3D_Models/fish.obj?raw';
import fishMtl from '../assets/3D_Models/fish.mtl?raw';
import sharkObj from '../assets/3D_Models/shark.obj?raw';
import sharkMtl from '../assets/3D_Models/shark.mtl?raw';
import lightsObj from '../assets/3D_Models/lights.obj?raw';
import lightsMtl from '../assets/3D_Models/lights.mtl?raw';
import algaeObj from '../assets/3D_Models/algae.obj?raw';
import algaeMtl from '../assets/3D_Models/algae.mtl?raw';
import anemoneObj from '../assets/3D_Models/anemone.obj?raw';
import anemoneMtl from '../assets/3D_Models/anemone.mtl?raw';
import mapLayout from '../../TrafficBackend/city_files/2026_base.txt?raw';

import type { ObjArrays } from '../libs/obj_loader.ts';

const contestSubmission = {
    year: 2026,
    classroom: 321,
    name: 'Equipo 7',
    status: 'Not submitted',
};

function emptyMeshArrays(): ObjArrays {
    return {
        a_position: { numComponents: 3, data: [] },
        a_color: { numComponents: 4, data: [] },
        a_normal: { numComponents: 3, data: [] },
        a_specular: { numComponents: 3, data: [] },
        a_shininess: { numComponents: 1, data: [] },
        a_texCoord: { numComponents: 2, data: [] },
        a_signal: { numComponents: 1, data: [] },
    };
}

function buildSeafloor(mapText: string): ObjArrays {
    const rows = mapText.split(/\r?\n/).filter((row) => row.length > 0);
    const arrays = emptyMeshArrays();
    // Edge-to-edge cells let connected street symbols read as one path instead
    // of a set of separated sand squares.
    const tileSize = 0.5;
    const floorY = 0.42;

    rows.forEach((row, rowIndex) => {
        [...row].forEach((cell, x) => {
            const z = rows.length - rowIndex - 1;
            const isRoad = '<>^vSs'.includes(cell);
            const base = isRoad
                ? [0.78, 0.64, 0.43] // continuous warm sand road surface
                : cell === '#'
                    ? [0.34, 0.43, 0.35] // darker reef bed beneath kelp
                    : [0.43, 0.48, 0.39]; // sheltered seabed around the reef
            const variation = isRoad ? 0 : ((x * 7 + rowIndex * 11) % 5) * 0.012;
            const color = base.map((component) => Math.min(1, component + variation));
            const x0 = x - tileSize, x1 = x + tileSize;
            const z0 = z - tileSize, z1 = z + tileSize;
            const corners = [[x0, floorY, z0], [x0, floorY, z1], [x1, floorY, z1], [x1, floorY, z0]];
            const triangles = [[0, 1, 2], [0, 2, 3]];
            for (const triangle of triangles) {
                for (const cornerIndex of triangle) {
                    arrays.a_position.data.push(...corners[cornerIndex]);
                    arrays.a_color.data.push(...color, 1);
                    arrays.a_normal.data.push(0, 1, 0);
                    arrays.a_specular.data.push(0.08, 0.08, 0.08);
                    arrays.a_shininess.data.push(12);
                    arrays.a_texCoord.data.push(0, 0);
                    arrays.a_signal.data.push(0);
                }
            }
        });
    });
    return arrays;
}

/** Merge every matching map model into one draw-ready static mesh. */
function buildMapModelField(source: ObjArrays, mapText: string, targetCell: string): ObjArrays {
    const rows = mapText.split(/\r?\n/).filter((row) => row.length > 0);
    const field = emptyMeshArrays();
    const vertexCount = source.a_position.data.length / 3;

    rows.forEach((row, rowIndex) => {
        [...row].forEach((cell, x) => {
            if (cell !== targetCell) return;
            const z = rows.length - rowIndex - 1;
            const seed = (x * 19 + rowIndex * 13) % 17;
            const colonySize = targetCell === 'D' ? 3 : targetCell === '#' ? 2 : 1;
            for (let colonyIndex = 0; colonyIndex < colonySize; colonyIndex++) {
                const colonyAngle = colonyIndex * (Math.PI * 2 / colonySize);
                const angle = seed * 0.37 + colonyAngle;
                const horizontalScale = targetCell === '#'
                    ? 1.45 + (seed % 5) * 0.09
                    : targetCell === 'D'
                        ? 1.35 + (seed % 4) * 0.05
                        : 0.92 + (seed % 4) * 0.035;
                const verticalScale = targetCell === '#'
                    ? 1.45 + (seed % 6) * 0.12
                    : targetCell === 'D'
                        ? 1.30 + (seed % 5) * 0.08
                        : 0.92 + (seed % 5) * 0.055;
                const clusterRadius = targetCell === 'D' ? 0.16 : targetCell === '#' ? 0.22 : 0;
                const offsetX = Math.cos(colonyAngle) * clusterRadius;
                const offsetZ = Math.sin(colonyAngle) * clusterRadius;
                const cosine = Math.cos(angle), sine = Math.sin(angle);
                for (let index = 0; index < vertexCount; index++) {
                    const offset = index * 3;
                    const px = source.a_position.data[offset] * horizontalScale;
                    const py = source.a_position.data[offset + 1] * verticalScale;
                    const pz = source.a_position.data[offset + 2] * horizontalScale;
                    field.a_position.data.push(x + offsetX + px * cosine + pz * sine, 0.43 + py, z + offsetZ - px * sine + pz * cosine);

                    const nx = source.a_normal.data[offset] * cosine + source.a_normal.data[offset + 2] * sine;
                    const ny = source.a_normal.data[offset + 1];
                    const nz = -source.a_normal.data[offset] * sine + source.a_normal.data[offset + 2] * cosine;
                    field.a_normal.data.push(nx, ny, nz);
                    const colorOffset = index * 4;
                    field.a_color.data.push(
                        source.a_color.data[colorOffset], source.a_color.data[colorOffset + 1],
                        source.a_color.data[colorOffset + 2], source.a_color.data[colorOffset + 3],
                    );
                const materialOffset = index * 3;
                field.a_specular.data.push(
                    source.a_specular.data[materialOffset], source.a_specular.data[materialOffset + 1],
                    source.a_specular.data[materialOffset + 2],
                );
                field.a_shininess.data.push(source.a_shininess.data[index]);
                    const uvOffset = index * 2;
                    field.a_texCoord.data.push(source.a_texCoord.data[uvOffset], source.a_texCoord.data[uvOffset + 1]);
                    field.a_signal.data.push(0);
                }
            }
        });
    });
    return field;
}

class APIConnectionScene extends Scene {

    // Variable for the scene settings
    settings = {
        // Speed in degrees
        rotationSpeed: {
            x: 10,
            y: 10,
            z: 10,
        },
        updateDelay: 1000,
        numAgents: 20,
    };

    // Duration of the animation in milliseconds
    camera: Camera3D;
    sceneLights: Light3D[] = [];
    elapsed: number = 0;
    animationTime: number = 0;
    isReinitializingAgents: boolean = false;
    pendingUpdate: Promise<void> | undefined;
    terrain!: Object3DProgram;
    algaeField!: Object3DProgram;
    anemoneField!: Object3DProgram;

    constructor(gl: WebGL2RenderingContext) {
        super(gl, {
            phong: {vs: vsPhongGLSL, fs: fsPhongGLSL},
        });

        // Frame the full map: its cells use positive map coordinates, so a
        // camera aimed at the world origin only shows an empty corner.
        const mapRows = mapLayout.split(/\r?\n/).filter((row) => row.length > 0);
        const mapWidth = Math.max(...mapRows.map((row) => row.length));
        const mapCenterX = mapWidth / 2;
        const mapCenterZ = mapRows.length / 2;
        const mapViewDistance = Math.hypot(mapWidth, mapRows.length) * 0.82;

        // Configure the camera for the entire map.
        this.camera = new Camera3D(
            0,              // ID
            mapViewDistance,
            4,              // Azimut
            0.8,            // Elevation
            [mapCenterX, 0, mapCenterZ + 10],
            [mapCenterX, 0, mapCenterZ]);
        // Make the camera respond to keyboard events
        this.camera.setupControls(gl.canvas as HTMLCanvasElement);

        // Fixed scene light. Ambient and diffuse Phong terms keep the models
        // visible without adding light controls or a light marker to the GUI.
        this.sceneLights.push(new Light3D(
            0,
            [14, 22, 14],
            [0.6, 0.6, 0.6, 1],
            [1.0, 1.0, 1.0, 1],
            [1.18, 1.18, 1.22, 1],
        ));

        // Previous shared cube for dynamic agents, preserved as a reference:
        // this.object = this.addObject('cube', 'phong', cubeFaceColors(0.5), randomColor());

        // Keep a grey cube only for static obstacles. Supply a zero signal
        // attribute so its material can never inherit the squid's light tint.
        const staticCubeArrays = cubeFaceColors(0.5);
        Object.assign(staticCubeArrays, {
            a_signal: { numComponents: 1, data: Array(24).fill(0) },
            a_specular: { numComponents: 3, data: Array(72).fill(0.16) },
            a_shininess: { numComponents: 1, data: Array(24).fill(28) },
        });
        this.addObject('staticCube', 'phong', staticCubeArrays, [0.72, 0.75, 0.78, 1]);

        const models = new ObjLoader().loadObjects({
            fish: { obj: fishObj, mtl: fishMtl },
            shark: { obj: sharkObj, mtl: sharkMtl },
            lights: { obj: lightsObj, mtl: lightsMtl },
            algae: { obj: algaeObj, mtl: algaeMtl },
            anemone: { obj: anemoneObj, mtl: anemoneMtl },
        });
        const fishModel = this.addObject('fish', 'phong', models.get('fish')!, [1, 1, 1, 1]);
        fishModel.transforms.s = { x: 0.68, y: 0.68, z: 0.68 };
        const sharkModel = this.addObject('shark', 'phong', models.get('shark')!, [1, 1, 1, 1]);
        sharkModel.transforms.s = { x: 0.70, y: 0.70, z: 0.70 };
        const lightsModel = this.addObject('lights', 'phong', models.get('lights')!, [1, 1, 1, 1]);
        lightsModel.transforms.s = { x: 0.22, y: 0.22, z: 0.22 };

        // Read the map directly: roads get sand, '#' cells get kelp, and each
        // 'D' cells get a small cluster of detailed 3D anemones.
        this.terrain = this.addObject('terrain', 'phong', buildSeafloor(mapLayout), [1, 1, 1, 1]);
        this.algaeField = this.addObject(
            'algaeField', 'phong', buildMapModelField(models.get('algae')!, mapLayout, '#'), [1, 1, 1, 1],
        );
        this.anemoneField = this.addObject(
            'anemoneField', 'phong', buildMapModelField(models.get('anemone')!, mapLayout, 'D'), [1, 1, 1, 1],
        );
    }

    prepareObject(object: Object3DProgram, viewProjectionMatrix: Mat4): void {
        // Get the WebGL context and program info

        // Prepare the vector for translation and scale
        const v3_tra: Vec3 = object.posArray;
        const v3_sca: Vec3 = object.scaArray;

        // Create the individual transform matrices
        const scaMat: Mat4 = M4.scale(v3_sca);
        const rotXMat: Mat4 = M4.rotationX(object.transforms.rr.x);
        const swimSway = object.geometryName === 'fish' || object.geometryName === 'shark'
            ? Math.sin(this.animationTime * 0.003 + object.swimPhase) * 0.055
            : 0;
        const rotYMat: Mat4 = M4.rotationY(object.transforms.rr.y + swimSway);
        const rotZMat: Mat4 = M4.rotationZ(object.transforms.rr.z);
        const traMat: Mat4 = M4.translation(v3_tra);

        // Create the composite matrix with all transformations
        let transforms: Mat4 = M4.identity();
        transforms = M4.multiply(scaMat, transforms);
        transforms = M4.multiply(rotXMat, transforms);
        transforms = M4.multiply(rotYMat, transforms);
        transforms = M4.multiply(rotZMat, transforms);
        transforms = M4.multiply(traMat, transforms);

        // Apply the projection to the final matrix for the
        // World-View-Projection
        const wvpMat: Mat4 = M4.multiply(viewProjectionMatrix, transforms);

        // The matrix to be used for normal transformations
        const normalMat = M4.transpose(M4.inverse(transforms));

        let uniforms = {
            u_world: transforms,
            u_worldViewProjection: wvpMat,
            u_worldInverseTransform: normalMat,
            u_tint: object.geometryName === 'lights' ? [1, 1, 1, 1] : object.color,
            u_useMaterialColor: object.geometryName !== 'staticCube',
            u_signalColor: object.geometryName === 'lights' ? object.color : [1, 1, 1, 1],
            u_isBubble: object.geometryName === 'lights',
            u_swim: object.geometryName === 'fish' || object.geometryName === 'shark',
            u_time: this.animationTime,
            u_swimPhase: object.swimPhase,
        }

        this.drawObject(object.geometryName, uniforms);
    }

    // Function to do the actual display of the scene
    async render(deltaTime: number): Promise<number> {
        const { gl } = this;

        // Clear the canvas
        // Leave untouched pixels transparent so the ocean artwork on the
        // canvas shows behind the map and the animated models.
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        // Tell webgl to cull faces
        gl.enable(gl.CULL_FACE);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.depthMask(true);

        // Scene uniforms
        const globalUniforms = {
            u_lightWorldPosition: this.sceneLights[0].posArray,
            u_cameraWorldPosition: this.camera.posArray,
            u_ambientLight: this.sceneLights[0].ambient,
            u_diffuseLight: this.sceneLights[0].diffuse,
            u_specularLight: this.sceneLights[0].specular,
        }
        // Set the global uniforms for all the programs used
        for (const [_name, program] of this.programs) {
            gl.useProgram(program.program);
            twgl.setUniforms(program, globalUniforms);
        }

        // Check for camera keys and update the camera position
        this.animationTime += deltaTime;
        this.camera.checkKeys(deltaTime);
        const viewProjectionMatrix = this.camera.setupViewProjection(gl);

        this.prepareObject(this.terrain, viewProjectionMatrix);
        this.prepareObject(this.algaeField, viewProjectionMatrix);
        this.prepareObject(this.anemoneField, viewProjectionMatrix);
        this.renderAgents(viewProjectionMatrix, deltaTime);

        // Bubbles are translucent; keep depth testing but avoid writing their
        // surfaces into the depth buffer so the map remains visible through them.
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        this.renderTrafficLights(viewProjectionMatrix, deltaTime);
        gl.depthMask(true);
        gl.disable(gl.BLEND);

        // Update the scene after the elapsed duration
        if (this.isReinitializingAgents) {
            this.elapsed = 0;
        } else if (this.elapsed >= this.settings.updateDelay) {
            this.elapsed = 0;
            const updateTask = update(this, 'staticCube');
            this.pendingUpdate = updateTask;
            await updateTask;
            if (this.pendingUpdate === updateTask) this.pendingUpdate = undefined;
        } else {
            this.elapsed += deltaTime;
        }

        return 0;
    }

    renderAgents(
        viewProjectionMatrix: Mat4,
        deltaTime: number
    ): void {
        for (const object of agents) {
            object.motionElapsed = Math.min(object.motionDuration, object.motionElapsed + deltaTime);
            // The backend advances one road cell per update; constant-speed
            // interpolation between snapshots prevents a stop-start glide.
            const blend = object.motionDuration > 0
                ? object.motionElapsed / object.motionDuration
                : 1;
            object.setPosition(
                object.motionFrom[0] + (object.motionTo[0] - object.motionFrom[0]) * blend,
                object.motionFrom[1] + (object.motionTo[1] - object.motionFrom[1]) * blend,
                object.motionFrom[2] + (object.motionTo[2] - object.motionFrom[2]) * blend,
            );
            const yawDifference = Math.atan2(
                Math.sin(object.targetYaw - object.transforms.rr.y),
                Math.cos(object.targetYaw - object.transforms.rr.y),
            );
            const turnBlend = 1 - Math.exp(-deltaTime * 0.008);
            object.transforms.rr.y += yawDifference * turnBlend;
            this.prepareObject(object, viewProjectionMatrix);
        }

    }

    renderTrafficLights(viewProjectionMatrix: Mat4, deltaTime: number): void {
        for (const object of trafficLights) {
            const yawDifference = Math.atan2(
                Math.sin(object.targetYaw - object.transforms.rr.y),
                Math.cos(object.targetYaw - object.transforms.rr.y),
            );
            object.transforms.rr.y += yawDifference * (1 - Math.exp(-deltaTime * 0.006));
            this.prepareObject(object, viewProjectionMatrix);
        }
    }

    // Setup UI controls to transform the object
    setupUI() {
        const gui = new GUI();

        const animFolder = gui.addFolder('Animation:')

        animFolder.add( this.settings, 'updateDelay', 0, 2000)

        const simFolder = gui.addFolder('Simulation:')

        simFolder.add(this.settings,'numAgents', 1, 40,1).name('#Agents:').onFinishChange(async (value: number) => {
                this.isReinitializingAgents = true;
                try {
                    if (this.pendingUpdate) await this.pendingUpdate;
                    await initAgentsModel(value);
                } finally {
                    this.isReinitializingAgents = false;
                }
            });

        simFolder.add(simSettings, 'unlimited').name('Unlimited Spawn')
        .onFinishChange((value : number)=>{
            sendSettings();
        })

        simFolder.add(simSettings, 'predator').name('Shark')
        .onChange (()=>{
            sendSettings();
        })

        simFolder.add(stats, 'active').name('Active Prey:').listen().disable();

        simFolder.add(stats, 'arrived').name ('Arrived Prey:').listen().disable();

        simFolder.add(stats, 'eaten').name('Eaten Prey'). listen().disable();

        const contestFolder = gui.addFolder('Contest:');
        contestFolder.add(contestSubmission, 'year', 2000, 2100, 1).name('Year');
        contestFolder.add(contestSubmission, 'classroom').name('Classroom');
        contestFolder.add(contestSubmission, 'name').name('Team');
        contestFolder.add(contestSubmission, 'status').name('Submission:').listen().disable();
        contestFolder.add({submit: async () => {
            contestSubmission.status = 'Submitting...';
            try {
                const result = await submitContestAttempt({
                    year: contestSubmission.year,
                    classroom: Number(contestSubmission.classroom),
                    name: contestSubmission.name,
                });
                contestSubmission.status = `Sent (HTTP ${result.status_code})`;
            } catch (error) {
                contestSubmission.status = `Failed: ${error instanceof Error ? error.message : String(error)}`;
            }
        }}, 'submit').name('Validate attempt');
    }
}

/*
 * Main function to initialize the WebGL context, create the scene, and set up the UI.
 */
async function main(): Promise<number> {
    const canvas = document.querySelector('canvas');
    if (!canvas) {
        throw new Error('No canvas element found in the document');
    }

    const gl = canvas.getContext('webgl2', { alpha: true });
    if (!gl) {
        throw new Error('WebGL2 is not supported by this browser');
    }

    const scene = new APIConnectionScene(gl);

    // Initialize the agents model
    await initAgentsModel();

    // Get the agents and obstacles
    await getAgents(scene, 'staticCube');
    await getTrafficLights(scene, 'staticCube');

    scene.setupUI();
    scene.draw(0);

    return 0;
}

main()
