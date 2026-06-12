/* eslint-disable no-useless-concat */
import React, { useState, useEffect, useRef, useMemo, forwardRef, useImperativeHandle } from 'react';

// We embed the Three.js scene in a self-contained HTML string rendered inside an iframe,
// and communicate mic data via postMessage.

function buildSceneHTML() {
    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  html, body { background:transparent !important; background-color:transparent !important; overflow:hidden; width:100vw; height:100vh; color-scheme: dark; }
  canvas { display:block; }
  #status {
    position:fixed; bottom:20px; left:50%; transform:translateX(-50%);
    font-family:'SF Mono', monospace; font-size:11px; letter-spacing:0.15em;
    color:rgba(0,180,255,0.5); pointer-events:none; text-transform:uppercase;
    transition: opacity 0.5s;
  }
</style>
<script type="importmap">
{
  "imports": {
    "three": "https://unpkg.com/three@0.160.0/build/three.module.js",
    "three/addons/": "https://unpkg.com/three@0.160.0/examples/jsm/"
  }
}
</scr`+ `ipt>
</head>
<body>
<div id="status">initializing</div>
<scr`+ `ipt type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ---- Shared mic state ----
let micLevel = 0;      // 0..1 smoothed
let micPeak  = 0;      // for pulse flash
let micActive = false;

// ---- Settings ----
let baseColor = new THREE.Color(0x0084ff);

window.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'MIC_DATA') {
    micLevel  = e.data.level;
    micPeak   = e.data.peak;
    micActive = e.data.active;
  }
  if (e.data && e.data.type === 'BLOB_SETTINGS') {
    if (e.data.color) {
      baseColor.set(e.data.color);
      
      // Update materials
      plasmaMat.uniforms.uColorMid.value.copy(baseColor);
      
      // Derive deep color (darker)
      plasmaMat.uniforms.uColorDeep.value.copy(baseColor).multiplyScalar(0.2);
      
      // Derive bright color (lighter)
      plasmaMat.uniforms.uColorBright.value.copy(baseColor).lerp(new THREE.Color(0xffffff), 0.6);
    }
  }
});

// ---- GLSL Noise ----
const noiseFunctions = \`
  vec3 mod289(vec3 x){ return x - floor(x*(1./289.))*289.; }
  vec4 mod289(vec4 x){ return x - floor(x*(1./289.))*289.; }
  vec4 permute(vec4 x){ return mod289(((x*34.)+1.)*x); }
  vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314*r; }
  float snoise(vec3 v){
    const vec2 C=vec2(1./6.,1./3.);
    const vec4 D=vec4(0.,.5,1.,2.);
    vec3 i=floor(v+dot(v,C.yyy));
    vec3 x0=v-i+dot(i,C.xxx);
    vec3 g=step(x0.yzx,x0.xyz);
    vec3 l=1.-g;
    vec3 i1=min(g.xyz,l.zxy);
    vec3 i2=max(g.xyz,l.zxy);
    vec3 x1=x0-i1+C.xxx;
    vec3 x2=x0-i2+C.yyy;
    vec3 x3=x0-D.yyy;
    i=mod289(i);
    vec4 p=permute(permute(permute(
      i.z+vec4(0.,i1.z,i2.z,1.))
      +i.y+vec4(0.,i1.y,i2.y,1.))
      +i.x+vec4(0.,i1.x,i2.x,1.));
    float n_=.142857142857;
    vec3 ns=n_*D.wyz-D.xzx;
    vec4 j=p-49.*floor(p*ns.z*ns.z);
    vec4 x_=floor(j*ns.z);
    vec4 y_=floor(j-7.*x_);
    vec4 x=x_*ns.x+ns.yyyy;
    vec4 y=y_*ns.x+ns.yyyy;
    vec4 h=1.-abs(x)-abs(y);
    vec4 b0=vec4(x.xy,y.xy);
    vec4 b1=vec4(x.zw,y.zw);
    vec4 s0=floor(b0)*2.+1.;
    vec4 s1=floor(b1)*2.+1.;
    vec4 sh=-step(h,vec4(0.));
    vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
    vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
    vec3 p0=vec3(a0.xy,h.x);
    vec3 p1=vec3(a0.zw,h.y);
    vec3 p2=vec3(a1.xy,h.z);
    vec3 p3=vec3(a1.zw,h.w);
    vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
    p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
    vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);
    m=m*m;
    return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
  }
  float fbm(vec3 p){
    float t=0.,a=.5,f=1.;
    for(int i=0;i<5;i++){t+=snoise(p*f)*a;a*=.5;f*=2.;}
    return t;
  }
\`;

// ---- Scene ----
const scene = new THREE.Scene();
scene.background = null; // transparent

const camera = new THREE.PerspectiveCamera(60, innerWidth/innerHeight, 0.1, 100);
camera.position.z = 2.6;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setClearColor(0x000000, 0); // Ensure transparent background
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 1.5;
controls.maxDistance = 8;

const mainGroup = new THREE.Group();
scene.add(mainGroup);

// --- Shell ---
const shellGeo = new THREE.SphereGeometry(1.0, 64, 64);
const shellVS = \`
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  void main(){
    vNormal=normalize(normalMatrix*normal);
    vec4 mv=modelViewMatrix*vec4(position,1.);
    vViewPosition=-mv.xyz;
    gl_Position=projectionMatrix*mv;
  }
\`;
const shellFS = \`
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  uniform vec3 uColor;
  uniform float uOpacity;
  void main(){
    float f=pow(1.-dot(normalize(vNormal),normalize(vViewPosition)),2.5);
    gl_FragColor=vec4(uColor,f*uOpacity);
  }
\`;

const shellBackMat = new THREE.ShaderMaterial({
  vertexShader:shellVS, fragmentShader:shellFS,
  uniforms:{ uColor:{value:new THREE.Color(0x000055)}, uOpacity:{value:0.3} },
  transparent:true, blending:THREE.AdditiveBlending, side:THREE.BackSide, depthWrite:false
});
const shellFrontMat = new THREE.ShaderMaterial({
  vertexShader:shellVS, fragmentShader:shellFS,
  uniforms:{ uColor:{value:new THREE.Color(0x0066ff)}, uOpacity:{value:0.41} },
  transparent:true, blending:THREE.AdditiveBlending, side:THREE.FrontSide, depthWrite:false
});
mainGroup.add(new THREE.Mesh(shellGeo, shellBackMat));
mainGroup.add(new THREE.Mesh(shellGeo, shellFrontMat));

// --- Plasma ---
const plasmaGeo = new THREE.SphereGeometry(0.998, 128, 128);
const plasmaMat = new THREE.ShaderMaterial({
  uniforms:{
    uTime:{value:0},
    uScale:{value:0.2},
    uBrightness:{value:1.31},
    uThreshold:{value:0.09},
    uMic:{value:0.0},
    uColorDeep:{value:new THREE.Color(0x001433)},
    uColorMid:{value:new THREE.Color(0x0084ff)},
    uColorBright:{value:new THREE.Color(0x00ffe1)},
  },
  vertexShader:\`
    uniform float uTime;
    uniform float uMic;
    varying vec3 vPosition;
    varying vec3 vNormal;
    varying vec3 vViewPosition;

    \${noiseFunctions}

    void main(){
      vPosition=position;
      // Displace vertices with noise driven by mic
      float disp = snoise(position * 2.0 + uTime * 0.3) * 0.08 * uMic;
      vec3 displaced = position + normal * disp;

      vNormal=normalize(normalMatrix*normal);
      vec4 mv=modelViewMatrix*vec4(displaced,1.);
      vViewPosition=-mv.xyz;
      gl_Position=projectionMatrix*mv;
    }
  \`,
  fragmentShader:\`
    uniform float uTime;
    uniform float uScale;
    uniform float uBrightness;
    uniform float uThreshold;
    uniform float uMic;
    uniform vec3 uColorDeep;
    uniform vec3 uColorMid;
    uniform vec3 uColorBright;
    varying vec3 vPosition;
    varying vec3 vNormal;
    varying vec3 vViewPosition;

    \${noiseFunctions}

    void main(){
      vec3 p=vPosition*uScale;
      // Speed up internals with mic
      float speed = uTime * 0.05 + uMic * 0.15;
      vec3 q=vec3(
        fbm(p+vec3(0.,speed,0.)),
        fbm(p+vec3(5.2,1.3,2.8)+speed),
        fbm(p+vec3(2.2,8.4,.5)-uTime*0.02)
      );
      float density=fbm(p+2.*q);
      float t=(density+0.4)*0.8;

      // Mic boosts brightness threshold
      float thresh = uThreshold - uMic * 0.06;
      float alpha=smoothstep(thresh,.7,t);

      vec3 cWhite=vec3(1.);
      vec3 color=mix(uColorDeep,uColorMid,smoothstep(thresh,.5,t));
      color=mix(color,uColorBright,smoothstep(.5,.8,t));
      color=mix(color,cWhite,smoothstep(.8,1.,t));

      // Mic tints toward warm when loud
      color=mix(color, vec3(1.,.4,.1), uMic * 0.3);

      float facing=dot(normalize(vNormal),normalize(vViewPosition));
      float depthFactor=(facing+1.)*.5;
      float finalAlpha=alpha*(0.02+0.98*depthFactor);

      // Extra glow when loud
      float brightness = uBrightness + uMic * 1.2;
      gl_FragColor=vec4(color*brightness,finalAlpha);
    }
  \`,
  transparent:true, blending:THREE.AdditiveBlending,
  side:THREE.DoubleSide, depthWrite:false
});

const plasmaMesh = new THREE.Mesh(plasmaGeo, plasmaMat);
mainGroup.add(plasmaMesh);

// --- Particles ---
const pCount = 800;
const pPos = new Float32Array(pCount*3);
const pSizes = new Float32Array(pCount);
for(let i=0;i<pCount;i++){
  const r = 0.95*Math.cbrt(Math.random());
  const theta=Math.random()*Math.PI*2;
  const phi=Math.acos(2*Math.random()-1);
  pPos[i*3]=r*Math.sin(phi)*Math.cos(theta);
  pPos[i*3+1]=r*Math.sin(phi)*Math.sin(theta);
  pPos[i*3+2]=r*Math.cos(phi);
  pSizes[i]=Math.random();
}
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos,3));
pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSizes,1));

const pMat = new THREE.ShaderMaterial({
  uniforms:{ uTime:{value:0}, uMic:{value:0}, uColor:{value:new THREE.Color(0xffffff)} },
  vertexShader:\`
    uniform float uTime;
    uniform float uMic;
    attribute float aSize;
    varying float vAlpha;
    void main(){
      vec3 pos=position;
      // Particles scatter outward with mic
      pos *= 1.0 + uMic * 0.15;
      pos.y+=sin(uTime*.2+pos.x)*(.02+uMic*.04);
      pos.x+=cos(uTime*.15+pos.z)*(.02+uMic*.04);
      vec4 mv=modelViewMatrix*vec4(pos,1.);
      gl_Position=projectionMatrix*mv;
      float base=8.*aSize+4.;
      gl_PointSize=base*(1./-mv.z)*(1.+uMic*1.5);
      vAlpha=.8+.2*sin(uTime+aSize*10.);
    }
  \`,
  fragmentShader:\`
    uniform vec3 uColor;
    varying float vAlpha;
    void main(){
      vec2 uv=gl_PointCoord-vec2(.5);
      if(length(uv)>.5) discard;
      float g=pow(1.-length(uv)*2.,1.8);
      gl_FragColor=vec4(uColor,g*vAlpha);
    }
  \`,
  transparent:true, blending:THREE.AdditiveBlending, depthWrite:false
});
mainGroup.add(new THREE.Points(pGeo, pMat));

// --- Scale target ---
let scaleCurrent = 1.0;
let scaleTarget  = 1.0;

// --- Status label ---
const statusEl = document.getElementById('status');

// --- Animation ---
const clock = new THREE.Clock();
let smoothMic = 0;
let rotY = 0;

function animate(){
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();

  // Smooth mic
  smoothMic += (micLevel - smoothMic) * 0.12;

  // Scale blob
  scaleTarget = 1.0 + smoothMic * 0.28;
  scaleCurrent += (scaleTarget - scaleCurrent) * 0.08;
  mainGroup.scale.setScalar(scaleCurrent);

  // Rotation speeds up with voice
  rotY += 0.005 + smoothMic * 0.04;
  mainGroup.rotation.y = rotY;
  mainGroup.rotation.x += 0.002;

  // Shell color shifts with mic (blend towards white/bright when loud)
  shellFrontMat.uniforms.uColor.value.copy(baseColor).lerp(new THREE.Color(0xffffff), smoothMic * 0.5);
  shellFrontMat.uniforms.uOpacity.value = 0.41 + smoothMic * 0.4;

  // Plasma uniforms
  plasmaMat.uniforms.uTime.value = t * (1.2 + smoothMic * 2);
  plasmaMat.uniforms.uMic.value  = smoothMic;

  // Particles
  pMat.uniforms.uTime.value = t;
  pMat.uniforms.uMic.value  = smoothMic;
  pMat.uniforms.uColor.value.copy(baseColor);

  // Plasma inner rotation
  plasmaMesh.rotation.y = t * 0.08 + smoothMic * 0.5;

  // Status
  if(micActive){
    statusEl.style.opacity = smoothMic > 0.05 ? '1' : '0.3';
    statusEl.textContent = smoothMic > 0.05
      ? 'listening · ' + Math.round(smoothMic*100) + '%'
      : 'mic active · silent';
  } else {
    statusEl.style.opacity = '0.4';
    statusEl.textContent = 'tap to activate mic';
  }

  controls.update();
  renderer.render(scene, camera);
}

window.addEventListener('resize', ()=>{
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
});

animate();
</scr`+ `ipt>
</body>
</html>`;
}

// ─── Main React Component ───────────────────────────────────────────────────

const PlasmaBlob = forwardRef(({ blobColor, blobSize, blobPos, setBlobPos, isDragMode, onAudioResponse, setInterimTranscript, setIsProcessing, setIsListening, setIsAutomating, isSpeaking }, ref) => {
    const iframeRef = useRef(null);
    const analyserRef = useRef(null);
    const rafRef = useRef(null);
    const mediaRecorderRef = useRef(null);
    const audioChunksRef = useRef([]);
    const isUserSpeakingRef = useRef(false);
    const jarvisSpeakingRef = useRef(false);
    const cooldownUntilRef = useRef(0);
    const isProcessingRef = useRef(false);
    const [micState, setMicState] = useState("idle");

    // Expose manual controls to parent
    useImperativeHandle(ref, () => ({
        startManualRecording: () => {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === "inactive") {
                audioChunksRef.current = [];
                isUserSpeakingRef.current = true;
                if (setIsListening) setIsListening(true);
                mediaRecorderRef.current.start(250);
            }
        },
        stopManualRecording: () => {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
                isUserSpeakingRef.current = false;
                if (setIsListening) setIsListening(false);
                mediaRecorderRef.current.stop(); // will trigger onstop and send to backend
            }
        },
        cancelRecording: () => {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
                isUserSpeakingRef.current = false;
                if (setIsListening) setIsListening(false);
                audioChunksRef.current = []; // clear chunks
                if (setInterimTranscript) setInterimTranscript(""); // clear text
                mediaRecorderRef.current.stop(); // will see empty chunks and skip
            }
        }
    }));

    useEffect(() => {
        const wasSpeaking = jarvisSpeakingRef.current;
        jarvisSpeakingRef.current = isSpeaking;
        if (wasSpeaking && !isSpeaking) {
            cooldownUntilRef.current = Date.now() + 500; // short cooldown
        }
    }, [isSpeaking]);

    useEffect(() => {
        if (iframeRef.current && iframeRef.current.contentWindow) {
            iframeRef.current.contentWindow.postMessage({
                type: "BLOB_SETTINGS", color: blobColor
            }, "*");
        }
    }, [blobColor]);

    const isMicMuted = () => jarvisSpeakingRef.current || Date.now() < cooldownUntilRef.current;

    const startMicLoop = (analyser) => {
        const data = new Uint8Array(analyser.frequencyBinCount);

        const send = () => {
            analyser.getByteFrequencyData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
            const rms = Math.sqrt(sum / data.length) / 255;
            let peak = 0;
            for (let i = 0; i < data.length; i++) peak = Math.max(peak, data[i] / 255);
            // Pure visual loop, no auto-recording logic
            const vis = isMicMuted() ? 0 : rms;
            iframeRef.current?.contentWindow?.postMessage(
                { type: "MIC_DATA", level: isUserSpeakingRef.current ? vis : vis * 0.2, peak: isMicMuted() ? 0 : peak, active: !isMicMuted() }, "*"
            );
            rafRef.current = requestAnimationFrame(send);
        };
        rafRef.current = requestAnimationFrame(send);
    };

    const activateMic = async () => {
        if (micState !== "idle") return;
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
            });
            const ctx = new AudioContext();
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.8;
            source.connect(analyser);
            analyserRef.current = analyser;

            const mediaRecorder = new MediaRecorder(stream);
            mediaRecorderRef.current = mediaRecorder;

            mediaRecorder.ondataavailable = e => {
                if (e.data.size > 0) audioChunksRef.current.push(e.data);
            };

            mediaRecorder.onstop = async () => {
                if (audioChunksRef.current.length === 0) return;

                // Cancel JARVIS speech so user can always interrupt
                if (window.speechSynthesis.speaking) {
                    window.speechSynthesis.cancel();
                    jarvisSpeakingRef.current = false;
                    cooldownUntilRef.current = 0;
                }

                if (isProcessingRef.current) { audioChunksRef.current = []; return; }

                const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                audioChunksRef.current = [];

                if (audioBlob.size < 5000) return; // skip tiny noise

                isProcessingRef.current = true;
                if (setIsProcessing) setIsProcessing(true);
                if (setIsAutomating) setIsAutomating(true);

                const formData = new FormData();
                formData.append('audio', audioBlob, 'speech.webm');

                try {
                    const response = await fetch('http://localhost:5000/api/chat', {
                        method: 'POST', body: formData
                    });
                    const data = await response.json();
                    if (onAudioResponse) onAudioResponse(data);
                } catch (error) {
                    console.error("Backend API Error:", error);
                    if (setIsProcessing) setIsProcessing(false);
                    if (setIsAutomating) setIsAutomating(false);
                } finally {
                    isProcessingRef.current = false;
                }
            };

            setMicState("active");
            startMicLoop(analyser);
            // --- UI ONLY: Visual real-time feedback ---
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (SpeechRecognition) {
                const recognition = new SpeechRecognition();
                recognition.continuous = false; // Prevents silent hang bug
                recognition.interimResults = true;
                recognition.lang = 'en-US'; // Force English

                recognition.onresult = (event) => {
                    let text = "";
                    for (let i = event.resultIndex; i < event.results.length; ++i) {
                        text += event.results[i][0].transcript;
                    }
                    if (setInterimTranscript) setInterimTranscript(text);
                };

                recognition.onend = () => {
                    setTimeout(() => { try { recognition.start(); } catch(e){} }, 50);
                };

                recognition.start();
            }

        } catch (e) {
            console.error("Mic error:", e);
            setMicState("denied");
        }
    };

    useEffect(() => {
        return () => {
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
        };
    }, []);

    const blobURL = useMemo(() => {
        const htmlContent = buildSceneHTML();
        const blob = new Blob([htmlContent], { type: "text/html" });
        return URL.createObjectURL(blob);
    }, []);

    // Drag handling
    const handleMouseDown = (e) => {
        if (!isDragMode) return;
        e.preventDefault(); // prevent text selection while dragging

        const startX = e.clientX;
        const startY = e.clientY;
        const startPos = { ...blobPos };

        const handleMouseMove = (moveEvent) => {
            const dx = moveEvent.clientX - startX;
            const dy = moveEvent.clientY - startY;
            setBlobPos({
                top: startPos.top + dy,
                left: startPos.left + dx,
            });
        };

        const handleMouseUp = () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    };

    return (
        <div 
            style={{ 
                position: "fixed", 
                top: `${blobPos.top}px`, 
                left: `${blobPos.left}px`, 
                width: `${blobSize}px`, 
                height: `${blobSize}px`, 
                background: "transparent", 
                borderRadius: "50%", 
                overflow: "hidden", 
                zIndex: 999, 
                outline: "none",
                boxShadow: isDragMode ? "0 0 50px rgba(255, 50, 100, 0.6)" : "none",
                cursor: isDragMode ? "grab" : "default",
                transition: isDragMode ? "none" : "box-shadow 0.3s ease",
            }}
            onMouseDown={handleMouseDown}
        >
            <iframe
                ref={iframeRef}
                src={blobURL}
                onLoad={() => {
                    iframeRef.current?.contentWindow?.postMessage({
                        type: "BLOB_SETTINGS",
                        color: blobColor
                    }, "*");
                }}
                style={{ 
                    width: "100%", 
                    height: "100%", 
                    border: "none", 
                    outline: "none",
                    display: "block",
                    pointerEvents: isDragMode ? "none" : "auto" 
                }}
                title="Plasma Blob"
                allow="microphone"
                allowTransparency="true"
                frameBorder="0"
                sandbox="allow-scripts allow-same-origin"
            />

            {/* Drag Overlay */}
            {isDragMode && (
                <div style={{
                    position: "absolute",
                    top: 0, left: 0, right: 0, bottom: 0,
                    background: "rgba(255, 50, 100, 0.1)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "white",
                    fontFamily: "monospace",
                    fontSize: "14px",
                    textTransform: "uppercase",
                    letterSpacing: "2px",
                    textShadow: "0 2px 4px rgba(0,0,0,0.5)"
                }}>
                    Drag to Move
                </div>
            )}

            {/* Mic button overlay */}
            {!isDragMode && micState === "idle" && (
                <button
                    onClick={activateMic}
                    style={{
                        position: "absolute",
                        bottom: "10%",
                        left: "50%",
                        transform: "translateX(-50%)",
                        background: "rgba(0,100,255,0.15)",
                        border: "1px solid rgba(0,180,255,0.5)",
                        color: "rgba(0,200,255,0.9)",
                        fontFamily: "'SF Mono', 'Fira Code', monospace",
                        fontSize: "max(10px, 0.8rem)",
                        letterSpacing: "0.2em",
                        textTransform: "uppercase",
                        padding: "8px 16px",
                        borderRadius: 40,
                        cursor: "pointer",
                        backdropFilter: "blur(8px)",
                        transition: "all 0.2s",
                        whiteSpace: "nowrap"
                    }}
                    onMouseEnter={e => e.target.style.background = "rgba(0,120,255,0.3)"}
                    onMouseLeave={e => e.target.style.background = "rgba(0,100,255,0.15)"}
                >
                    ◉ Mic
                </button>
            )}

            {!isDragMode && micState === "denied" && (
                <div style={{
                    position: "absolute", bottom: "10%", left: "50%", transform: "translateX(-50%)",
                    color: "rgba(255,80,80,0.8)", fontFamily: "monospace", fontSize: 10,
                    letterSpacing: "0.15em", textTransform: "uppercase", whiteSpace: "nowrap"
                }}>
                    ✕ Mic denied
                </div>
            )}
        </div>
    );
});

export default PlasmaBlob;