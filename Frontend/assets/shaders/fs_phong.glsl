#version 300 es
precision highp float;

in vec3 v_normalVector;
in vec3 v_surfToLight;
in vec3 v_surfToView;
in vec3 v_specular;
in float v_shininess;
in vec4 v_color;
in float v_signal;

uniform vec4 u_ambientLight;
uniform vec4 u_diffuseLight;
uniform vec4 u_specularLight;
uniform vec4 u_tint;
uniform bool u_useMaterialColor;
uniform vec4 u_signalColor;
uniform bool u_isBubble;

out vec4 outColor;

void main() {
    vec3 normal = normalize(v_normalVector);
    vec3 surfaceToLight = normalize(v_surfToLight);
    vec3 surfaceToView = normalize(v_surfToView);
    vec3 materialColor = u_useMaterialColor ? v_color.rgb * u_tint.rgb : u_tint.rgb;
    vec3 baseColor = mix(materialColor, u_signalColor.rgb, v_signal);

    vec3 ambient = baseColor * u_ambientLight.rgb;
    float diffuseAmount = max(dot(normal, surfaceToLight), 0.0);
    vec3 diffuse = diffuseAmount * baseColor * u_diffuseLight.rgb;
    vec3 reflectedLight = reflect(-surfaceToLight, normal);
    float specularAmount = diffuseAmount > 0.0
        ? pow(max(dot(reflectedLight, surfaceToView), 0.0), max(v_shininess, 1.0))
        : 0.0;
    vec3 specular = specularAmount * v_specular * u_specularLight.rgb;
    float materialOpacity = u_useMaterialColor ? v_color.a : 1.0;

    vec3 litColor = ambient + diffuse + specular;
    float opacity = materialOpacity * u_tint.a;

    // A view-dependent Fresnel rim gives the signal spheres a glassy bubble
    // read without using specular lighting or changing their red/green color.
    if (u_isBubble) {
        float facing = max(dot(normal, surfaceToView), 0.0);
        float rim = pow(1.0 - facing, 2.2);
        vec3 paleRim = mix(baseColor, vec3(0.82, 0.93, 1.0), 0.38);
        litColor = mix(litColor * 0.72, paleRim, rim * 0.62);
        opacity *= mix(0.86, 1.0, rim);
    }

    outColor = vec4(litColor, opacity);
}
