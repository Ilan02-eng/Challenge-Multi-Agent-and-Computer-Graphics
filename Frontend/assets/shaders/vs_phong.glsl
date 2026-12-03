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
uniform bool u_swim;
uniform float u_time;
uniform float u_swimPhase;

out vec3 v_normalVector;
out vec3 v_surfToLight;
out vec3 v_surfToView;
out vec3 v_specular;
out float v_shininess;
out vec4 v_color;
out float v_signal;

void main() {
    vec4 localPosition = a_position;
    if (u_swim) {
        // Bend the rear half laterally so the tail swims while the head follows
        // the smooth position/orientation interpolation in the scene.
        float tailInfluence = clamp((-a_position.x - 0.05) / 0.95, 0.0, 1.0);
        localPosition.z += sin(u_time * 0.008 + a_position.x * 3.4 + u_swimPhase)
            * tailInfluence * tailInfluence * 0.075;
    }
    v_normalVector = (u_worldInverseTransform * vec4(a_normal, 0.0)).xyz;
    vec3 transformedPosition = (u_world * localPosition).xyz;
    v_surfToLight = u_lightWorldPosition - transformedPosition;
    v_surfToView = u_cameraWorldPosition - transformedPosition;
    v_specular = a_specular;
    v_shininess = a_shininess;
    v_color = a_color;
    v_signal = a_signal;
    gl_Position = u_worldViewProjection * localPosition;
}
