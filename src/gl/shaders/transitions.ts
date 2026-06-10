export const vertexShaderSource = `
  attribute vec2 a_position;
  attribute vec2 a_texCoord;
  varying vec2 v_texCoord;
  
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
    v_texCoord = a_texCoord;
  }
`

export const fadeFragmentShader = `
  precision mediump float;
  
  uniform sampler2D u_fromTexture;
  uniform sampler2D u_toTexture;
  uniform float u_progress;
  varying vec2 v_texCoord;
  
  void main() {
    vec4 fromColor = texture2D(u_fromTexture, v_texCoord);
    vec4 toColor = texture2D(u_toTexture, v_texCoord);
    gl_FragColor = mix(fromColor, toColor, u_progress);
  }
`

export const wipeFragmentShader = `
  precision mediump float;
  
  uniform sampler2D u_fromTexture;
  uniform sampler2D u_toTexture;
  uniform float u_progress;
  uniform vec2 u_direction;
  varying vec2 v_texCoord;
  
  void main() {
    vec2 dir = normalize(u_direction);
    float angle = dot(v_texCoord - 0.5, dir) + 0.5;
    
    vec4 fromColor = texture2D(u_fromTexture, v_texCoord);
    vec4 toColor = texture2D(u_toTexture, v_texCoord);
    
    float edge = smoothstep(0.0, 0.02, u_progress - angle);
    gl_FragColor = mix(fromColor, toColor, edge);
  }
`

export const slideFragmentShader = `
  precision mediump float;
  
  uniform sampler2D u_fromTexture;
  uniform sampler2D u_toTexture;
  uniform float u_progress;
  uniform vec2 u_direction;
  varying vec2 v_texCoord;
  
  void main() {
    vec2 dir = normalize(u_direction);
    vec2 offset = dir * u_progress;
    
    vec2 fromUV = v_texCoord + offset;
    vec2 toUV = v_texCoord - (1.0 - u_progress) * dir;
    
    vec4 fromColor = vec4(0.0);
    if (fromUV.x >= 0.0 && fromUV.x <= 1.0 && fromUV.y >= 0.0 && fromUV.y <= 1.0) {
      fromColor = texture2D(u_fromTexture, fromUV);
    }
    
    vec4 toColor = vec4(0.0);
    if (toUV.x >= 0.0 && toUV.x <= 1.0 && toUV.y >= 0.0 && toUV.y <= 1.0) {
      toColor = texture2D(u_toTexture, toUV);
    }
    
    float mask = step(0.5, dot(v_texCoord - 0.5, dir) + 0.5 + u_progress - 0.5);
    gl_FragColor = mix(fromColor, toColor, mask);
  }
`

export const zoomFragmentShader = `
  precision mediump float;
  
  uniform sampler2D u_fromTexture;
  uniform sampler2D u_toTexture;
  uniform float u_progress;
  varying vec2 v_texCoord;
  
  void main() {
    float fromScale = 1.0 + u_progress * 0.5;
    vec2 fromUV = (v_texCoord - 0.5) / fromScale + 0.5;
    
    float toScale = 1.5 - u_progress * 0.5;
    vec2 toUV = (v_texCoord - 0.5) / toScale + 0.5;
    
    vec4 fromColor = texture2D(u_fromTexture, fromUV);
    vec4 toColor = texture2D(u_toTexture, toUV);
    
    float alpha = smoothstep(0.3, 0.7, u_progress);
    gl_FragColor = mix(fromColor, toColor, alpha);
  }
`

export const flip3DFragmentShader = `
  precision mediump float;
  
  uniform sampler2D u_fromTexture;
  uniform sampler2D u_toTexture;
  uniform float u_progress;
  uniform vec2 u_axis;
  varying vec2 v_texCoord;
  
  void main() {
    vec2 axis = normalize(u_axis);
    float angle = u_progress * 3.14159;
    
    float cosA = cos(angle);
    float sinA = sin(angle);
    
    vec2 fromUV = v_texCoord - 0.5;
    float fromDot = dot(fromUV, axis);
    float fromPerp = length(fromUV - axis * fromDot);
    vec2 fromRotated = axis * fromDot * cosA + normalize(fromUV - axis * fromDot) * fromPerp;
    fromRotated += 0.5;
    
    float fromVisible = step(u_progress, 0.5) * step(fromRotated.x, 1.0) * step(0.0, fromRotated.x) * step(fromRotated.y, 1.0) * step(0.0, fromRotated.y);
    
    vec2 toUV = v_texCoord - 0.5;
    float toDot = dot(toUV, axis);
    float toAngle = angle - 3.14159;
    vec2 toRotated = axis * toDot * cos(toAngle) + normalize(toUV - axis * toDot) * length(toUV - axis * toDot);
    toRotated += 0.5;
    
    float toVisible = step(0.5, u_progress) * step(toRotated.x, 1.0) * step(0.0, toRotated.x) * step(toRotated.y, 1.0) * step(0.0, toRotated.y);
    
    vec4 fromColor = texture2D(u_fromTexture, clamp(fromRotated, 0.0, 1.0));
    vec4 toColor = texture2D(u_toTexture, clamp(toRotated, 0.0, 1.0));
    
    float depth = sin(angle);
    vec3 fromLight = vec3(0.5 + 0.5 * depth);
    vec3 toLight = vec3(0.5 + 0.5 * -depth);
    
    if (u_progress < 0.5) {
      gl_FragColor = vec4(fromColor.rgb * fromLight, fromColor.a);
    } else {
      gl_FragColor = vec4(toColor.rgb * toLight, toColor.a);
    }
  }
`

export const dissolveFragmentShader = `
  precision mediump float;
  
  uniform sampler2D u_fromTexture;
  uniform sampler2D u_toTexture;
  uniform float u_progress;
  uniform float u_noiseScale;
  varying vec2 v_texCoord;
  
  float random(vec2 st) {
    return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
  }
  
  float noise(vec2 st) {
    vec2 i = floor(st);
    vec2 f = fract(st);
    
    float a = random(i);
    float b = random(i + vec2(1.0, 0.0));
    float c = random(i + vec2(0.0, 1.0));
    float d = random(i + vec2(1.0, 1.0));
    
    vec2 u = f * f * (3.0 - 2.0 * f);
    
    return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
  }
  
  void main() {
    float n = noise(v_texCoord * u_noiseScale);
    
    vec4 fromColor = texture2D(u_fromTexture, v_texCoord);
    vec4 toColor = texture2D(u_toTexture, v_texCoord);
    
    float threshold = u_progress;
    float edge = smoothstep(threshold - 0.05, threshold + 0.05, n);
    
    gl_FragColor = mix(fromColor, toColor, edge);
  }
`

export const simpleFragmentShader = `
  precision mediump float;
  
  uniform sampler2D u_texture;
  varying vec2 v_texCoord;
  
  void main() {
    gl_FragColor = texture2D(u_texture, v_texCoord);
  }
`
