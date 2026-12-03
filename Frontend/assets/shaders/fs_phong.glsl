#version 300 es
precision highp float;

in vec3 v_normalVector;
in vec3 v_surfToLight;

uniform vec4 u_ambientColor;
uniform vec4 u_diffuseColor;
uniform vec4 u_ambientLight;
uniform vec4 u_diffuseLight;

out vec4 outColor;

void main() {
    vec3 normal = normalize(v_normalVector);
    vec3 surfaceToLight = normalize(v_surfToLight);

    vec3 ambient = u_ambientColor.rgb * u_ambientLight.rgb;
    float diffuseAmount = max(dot(normal, surfaceToLight), 0.0);
    vec3 diffuse = diffuseAmount * u_diffuseColor.rgb * u_diffuseLight.rgb;

    outColor = vec4(ambient + diffuse, 1.0);
}
