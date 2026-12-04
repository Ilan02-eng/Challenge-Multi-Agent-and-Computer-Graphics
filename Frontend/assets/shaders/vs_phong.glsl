#version 300 es
in vec4 a_position;
in vec4 a_color;
in vec3 a_normal;
in vec3 a_specular;
in float a_shininess;
in float a_signal;

uniform mat4 u_worldViewProjection;
uniform mat4 u_world;
uniform mat4 u_worldInverseTransform;
uniform vec3 u_lightWorldPosition;
uniform vec3 u_cameraWorldPosition;

out vec3 v_normalVector;
out vec3 v_surfToLight;
out vec3 v_surfToView;
out vec3 v_specular;
out float v_shininess;
out vec4 v_color;
out float v_signal;

void main() {
    v_normalVector = (u_worldInverseTransform * vec4(a_normal, 0.0)).xyz;
    vec3 transformedPosition = (u_world * a_position).xyz;
    v_surfToLight = u_lightWorldPosition - transformedPosition;
    v_surfToView = u_cameraWorldPosition - transformedPosition;
    v_specular = a_specular;
    v_shininess = a_shininess;
    v_color = a_color;
    v_signal = a_signal;
    gl_Position = u_worldViewProjection * a_position;
}
