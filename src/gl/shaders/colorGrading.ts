export const colorGradingVertexShader = `
  attribute vec2 a_position;
  attribute vec2 a_texCoord;
  varying vec2 v_texCoord;
  
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
    v_texCoord = a_texCoord;
  }
`

export const colorGradingFragmentShader = `
  precision highp float;
  
  uniform sampler2D u_image;
  uniform sampler2D u_lut1;
  uniform float u_lut1Intensity;
  uniform float u_lut1Size;
  uniform sampler2D u_lut2;
  uniform float u_lut2Intensity;
  uniform float u_lut2Size;
  uniform sampler2D u_lut3;
  uniform float u_lut3Intensity;
  uniform float u_lut3Size;
  uniform int u_lutCount;
  
  uniform float u_brightness;
  uniform float u_contrast;
  uniform float u_saturation;
  uniform float u_exposure;
  uniform float u_gamma;
  uniform vec3 u_gain;
  uniform vec3 u_lift;
  
  varying vec2 v_texCoord;
  
  vec3 applyLUT(vec3 color, sampler2D lut, float lutSize, float intensity) {
    if (intensity <= 0.0) return color;
    
    float blue = color.b * (lutSize - 1.0);
    float blueFloor = floor(blue);
    float blueFract = blue - blueFloor;
    
    float xOffset = blueFloor / lutSize;
    float xOffsetNext = (blueFloor + 1.0) / lutSize;
    
    vec2 uv1 = vec2(
      xOffset + color.r / lutSize,
      color.g
    );
    vec2 uv2 = vec2(
      xOffsetNext + color.r / lutSize,
      color.g
    );
    
    vec3 lutColor1 = texture2D(lut, uv1).rgb;
    vec3 lutColor2 = texture2D(lut, uv2).rgb;
    vec3 lutColor = mix(lutColor1, lutColor2, blueFract);
    
    return mix(color, lutColor, intensity);
  }
  
  vec3 applyBasicAdjustments(vec3 color) {
    color = color + u_brightness;
    
    color = (color - 0.5) * u_contrast + 0.5;
    
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    color = mix(vec3(luma), color, u_saturation);
    
    color = color * pow(2.0, u_exposure);
    
    color = pow(max(color, 0.0001), vec3(u_gamma));
    
    color = color * u_gain;
    
    color = color + u_lift;
    
    return color;
  }
  
  void main() {
    vec4 texColor = texture2D(u_image, v_texCoord);
    vec3 color = texColor.rgb;
    
    color = applyBasicAdjustments(color);
    
    color = clamp(color, 0.0, 1.0);
    
    if (u_lutCount >= 1 && u_lut1Intensity > 0.0) {
      color = applyLUT(color, u_lut1, u_lut1Size, u_lut1Intensity);
    }
    if (u_lutCount >= 2 && u_lut2Intensity > 0.0) {
      color = applyLUT(color, u_lut2, u_lut2Size, u_lut2Intensity);
    }
    if (u_lutCount >= 3 && u_lut3Intensity > 0.0) {
      color = applyLUT(color, u_lut3, u_lut3Size, u_lut3Intensity);
    }
    
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), texColor.a);
  }
`

export const simplePassthroughShader = `
  precision mediump float;
  
  uniform sampler2D u_texture;
  varying vec2 v_texCoord;
  
  void main() {
    gl_FragColor = texture2D(u_texture, v_texCoord);
  }
`
