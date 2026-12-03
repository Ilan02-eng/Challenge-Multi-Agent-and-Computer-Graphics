'use strict';

export interface Material {
    Ns?: number;
    Ka?: number[];
    Ks?: number[];
    Kd?: number[];
    opacity?: number;
}

/** Source strings for one model. Keep OBJ and MTL data paired per model. */
export interface ObjModelSource {
    obj: string;
    mtl?: string;
}

interface ObjData {
    vertices: number[][];
    normals: number[][];
    textures: number[][];
}

interface ObjFaceVertex {
    position?: number;
    texture?: number;
    normal?: number;
}

interface AttributeArray {
    numComponents: number;
    data: number[];
}

/** Vertex arrays for one model, ready for TWGL/WebGL. */
export interface ObjArrays {
    [attributeName: string]: AttributeArray;
    a_position: AttributeArray;
    a_color: AttributeArray;
    a_normal: AttributeArray;
    a_specular: AttributeArray;
    a_shininess: AttributeArray;
    a_texCoord: AttributeArray;
}

/** Parse one OBJ, or a named set of OBJ models, into independent mesh arrays. */
export class ObjLoader {
    private materials: Record<string, Material> = {};
    private materialInUse: Material | undefined;
    private materialInUseName = '';

    /**
     * Parse models under stable names such as `prey`, `predator`, and
     * `trafficLight`. Each model gets separate material state and geometry.
     */
    loadObjects(sources: Record<string, ObjModelSource>): Map<string, ObjArrays> {
        const models = new Map<string, ObjArrays>();
        for (const [name, source] of Object.entries(sources)) {
            const modelLoader = new ObjLoader();
            if (source.mtl) modelLoader.loadMtl(source.mtl);
            models.set(name, modelLoader.loadObj(source.obj));
        }
        return models;
    }

    private resolveIndex(value: string | undefined, count: number): number | undefined {
        if (!value) return undefined;
        const rawIndex = Number(value);
        if (!Number.isInteger(rawIndex) || rawIndex === 0) return undefined;
        const index = rawIndex > 0 ? rawIndex - 1 : count + rawIndex;
        return index >= 0 && index < count ? index : undefined;
    }

    private parseFace(parts: string[], obj: ObjData, arrays: ObjArrays): void {
        const face: ObjFaceVertex[] = parts.slice(1).map((part) => {
            const [position, texture, normal] = part.split('/');
            return {
                position: this.resolveIndex(position, obj.vertices.length),
                texture: this.resolveIndex(texture, obj.textures.length),
                normal: this.resolveIndex(normal, obj.normals.length),
            };
        });
        if (face.length < 3 || face.some((vertex) => vertex.position === undefined)) return;

        const diffuse = this.materialInUse?.Kd?.slice(0, 3) ?? [0.4, 0.4, 0.4];
        const specular = this.materialInUse?.Ks?.slice(0, 3) ?? [0.16, 0.16, 0.16];
        const shininess = Math.min(256, Math.max(1, this.materialInUse?.Ns ?? 32));

        // Triangulate polygons while preserving OBJ's separate position/UV/normal indices.
        for (let index = 1; index < face.length - 1; index++) {
            const triangle = [face[0], face[index], face[index + 1]];
            const p0 = obj.vertices[triangle[0].position!];
            const p1 = obj.vertices[triangle[1].position!];
            const p2 = obj.vertices[triangle[2].position!];
            const edgeA = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
            const edgeB = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
            const faceNormal = [
                edgeA[1] * edgeB[2] - edgeA[2] * edgeB[1],
                edgeA[2] * edgeB[0] - edgeA[0] * edgeB[2],
                edgeA[0] * edgeB[1] - edgeA[1] * edgeB[0],
            ];
            const length = Math.hypot(...faceNormal) || 1;
            const fallbackNormal = faceNormal.map((component) => component / length);

            for (const vertex of triangle) {
                arrays.a_position.data.push(...obj.vertices[vertex.position!]);
                arrays.a_normal.data.push(...(vertex.normal === undefined
                    ? fallbackNormal
                    : obj.normals[vertex.normal]));
                arrays.a_texCoord.data.push(...(vertex.texture === undefined
                    ? [0, 0]
                    : obj.textures[vertex.texture]));
                arrays.a_color.data.push(...diffuse, this.materialInUse?.opacity ?? 1);
                arrays.a_specular.data.push(...specular);
                arrays.a_shininess.data.push(shininess);
                const materialName = this.materialInUseName.toLowerCase();
                arrays.a_signal.data.push(materialName === 'signal' ? 1 : materialName === 'signal_body' ? 0.62 : 0);
            }
        }
    }

    loadObj(objString: string): ObjArrays {
        const obj: ObjData = { vertices: [], normals: [], textures: [] };
        const arrays: ObjArrays = {
            a_position: { numComponents: 3, data: [] },
            a_color: { numComponents: 4, data: [] },
            a_normal: { numComponents: 3, data: [] },
            a_specular: { numComponents: 3, data: [] },
            a_shininess: { numComponents: 1, data: [] },
            a_texCoord: { numComponents: 2, data: [] },
            a_signal: { numComponents: 1, data: [] },
        };
        this.materialInUse = undefined;
        this.materialInUseName = '';

        for (const rawLine of objString.split(/\r?\n/)) {
            const line = rawLine.split('#', 1)[0].trim();
            if (!line) continue;
            const parts = line.split(/\s+/);
            const values = parts.slice(1).map(Number);
            switch (parts[0]) {
                case 'v':
                    if (values.length >= 3) obj.vertices.push(values.slice(0, 3));
                    break;
                case 'vn':
                    if (values.length >= 3) obj.normals.push(values.slice(0, 3));
                    break;
                case 'vt':
                    if (values.length >= 1) obj.textures.push([values[0], values[1] ?? 0]);
                    break;
                case 'f':
                    this.parseFace(parts, obj, arrays);
                    break;
                case 'usemtl':
                    this.materialInUseName = parts[1] ?? '';
                    this.materialInUse = this.materials[this.materialInUseName];
                    break;
            }
        }

        if (arrays.a_position.data.length === 0) {
            throw new Error('OBJ file contains no valid faces.');
        }
        return arrays;
    }

    loadMtl(mtlString: string): void {
        this.materials = {};
        let currentMaterial: Material | undefined;
        for (const rawLine of mtlString.split(/\r?\n/)) {
            const line = rawLine.split('#', 1)[0].trim();
            if (!line) continue;
            const [keyword, ...values] = line.split(/\s+/);
            if (keyword === 'newmtl') {
                currentMaterial = this.materials[values[0]] = {};
                continue;
            }
            if (!currentMaterial) continue;
            const numbers = values.map(Number);
            if (keyword === 'Ns') currentMaterial.Ns = numbers[0];
            if (keyword === 'Ka') currentMaterial.Ka = numbers;
            if (keyword === 'Kd') currentMaterial.Kd = numbers;
            if (keyword === 'Ks') currentMaterial.Ks = numbers;
            if (keyword === 'd') currentMaterial.opacity = numbers[0];
            if (keyword === 'Tr') currentMaterial.opacity = 1 - numbers[0];
        }
    }
}
