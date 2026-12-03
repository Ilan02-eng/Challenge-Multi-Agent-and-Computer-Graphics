#version 300 es
in vec4 a_position;
in vec3 a_normal;

uniform mat4 u_worldViewProjection;
uniform mat4 u_world;
uniform mat4 u_worldInverseTransform;
uniform vec3 u_lightWorldPosition;

out vec3 v_normalVector;
out vec3 v_surfToLight;

void main() {
    v_normalVector = (u_worldInverseTransform * vec4(a_normal, 0.0)).xyz;
    vec3 transformedPosition = (u_world * a_position).xyz;
    v_surfToLight = u_lightWorldPosition - transformedPosition;
    gl_Position = u_worldViewProjection * a_position;
}
