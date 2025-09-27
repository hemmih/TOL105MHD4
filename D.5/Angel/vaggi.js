"use strict";

(function () {
  const canvas = document.getElementById("gl-canvas");
  const gl = canvas.getContext("webgl");
  if (!gl) { alert("WebGL not available"); return; }

  function resize(){
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const w = Math.floor(canvas.clientWidth * dpr);
    const h = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h; gl.viewport(0,0,w,h);
    }
  }
  window.addEventListener("resize", resize, {passive:true}); resize();

  
  function sh(t,src){ const s=gl.createShader(t); gl.shaderSource(s,src); gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s); return s; }
  function pr(v,f){ const p=gl.createProgram(); gl.attachShader(p,v); gl.attachShader(p,f); gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw gl.getProgramInfoLog(p); return p; }
  const vs = sh(gl.VERTEX_SHADER, document.getElementById("vs").textContent);
  const fs = sh(gl.FRAGMENT_SHADER, document.getElementById("fs").textContent);
  const program = pr(vs,fs); gl.useProgram(program);

  const a_position = gl.getAttribLocation(program, "a_position");
  const a_color    = gl.getAttribLocation(program, "a_color");
  const u_matrix   = gl.getUniformLocation(program, "u_matrix");

  const M = {
    id:()=>new Float32Array([1,0,0, 0,1,0, 0,0,1]),
    mul(A,B){const C=new Float32Array(9);
      for(let r=0;r<3;r++)for(let c=0;c<3;c++)
        C[c*3+r]=A[0*3+r]*B[c*3+0]+A[1*3+r]*B[c*3+1]+A[2*3+r]*B[c*3+2];
      return C;},
    t:(x,y)=>new Float32Array([1,0,0, 0,1,0, x,y,1]),
    r:a=>new Float32Array([Math.cos(a),Math.sin(a),0,-Math.sin(a),Math.cos(a),0,0,0,1]),
    s:(x,y)=>new Float32Array([x,0,0, 0,y,0, 0,0,1]),
  };

  // boxmyndun og rods
  const L_TOP = 0.22;      // fast thing svo allt fer ekki á flakk
  const L_ROD = 0.80;      
  const RW    = 0.028;     
  const BOX   = 0.27;      
  const OUTL  = 1.06;      

  function rect(x0,y0,x1,y1,c00,c10,c01,c11,out){
    out.push(
      x0,y0,...c00,  x1,y0,...c10,  x0,y1,...c01,
      x0,y1,...c01,  x1,y0,...c10,  x1,y1,...c11
    );
  }

  const blueFront=[0.10,0.55,1.00], blueFrontDark=[0.04,0.27,0.60];
  const blueSide=[0.07,0.42,0.90],  blueTop=[0.20,0.70,1.00];
  const outline=[0.02,0.08,0.25],   rodCol=[0.08,0.20,0.95];

  const data=[];
  rect(-RW*0.5,0, RW*0.5,-L_ROD, rodCol,rodCol,rodCol,rodCol, data);
  const H=0.5, skew=0.18, drop=0.10;
  rect(-H,-H, H,H, blueFrontDark,blueFront,blueFront,blueFrontDark, data);               // front
  //rect(H,-H, H+skew,H-drop, blueSide,blueSide,blueSide,blueSide, data);                  // var litið ,,hamar edge" en hætti við í bili til að hafa einfalda kassa
  rect(-H,H, -H+skew,H-drop, blueTop,blueTop,blueTop,blueTop, data);                     // top
  const dataOutline=[]; rect(-H*OUTL,-H*OUTL, H*OUTL,H*OUTL, outline,outline,outline,outline, dataOutline);

  const STRIDE=5*4;
  function makeVBO(a){ const b=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); return b; }
  const vbo = makeVBO(data), vboOutline = makeVBO(dataOutline);

  const COUNT_ROD=6, OFFSET_ROD=0;
  const COUNT_FRONT=6, OFFSET_FRONT=COUNT_ROD*STRIDE;
  const COUNT_SIDE=6,  OFFSET_SIDE =(COUNT_ROD+COUNT_FRONT)*STRIDE;
  const COUNT_TOP=6,   OFFSET_TOP  =(COUNT_ROD+COUNT_FRONT+COUNT_SIDE)*STRIDE;
  const COUNT_OUTLINE=6;

  function bind(b){
    gl.bindBuffer(gl.ARRAY_BUFFER,b);
    gl.enableVertexAttribArray(a_position);
    gl.vertexAttribPointer(a_position,2,gl.FLOAT,false,STRIDE,0);
    gl.enableVertexAttribArray(a_color);
    gl.vertexAttribPointer(a_color,3,gl.FLOAT,false,STRIDE,2*4);
  }

  
  const MAX_ANG = Math.PI/4;     
  const OMEGA   = 2.25;          // hraði!
  const HALF_T  = Math.PI/OMEGA; 
  const QUART_T = Math.PI/(2*OMEGA);
  const TOP_Y   = 0.95;

  
  const PIVOT_L = -0.12;
  const PIVOT_R =  0.12;

  // byrja vinstri uppi til að mynda the motion
  const START = "left";


  const OUT = { left: -1, right: +1 };

 
 let state = 0;
  let active = START; 
  let t = 0;

  let last = performance.now();
  function tick(now){
    const dt = Math.min(0.033,(now-last)/1000); last = now;
    t += dt;

    if (state===0 && t>=QUART_T) { state=1; active = (active==="left"?"right":"left"); t=0; }
    else if (state===1 && t>=HALF_T) { state=2; active = (active==="left"?"right":"left"); t=0; }
    else if (state===2 && t>=HALF_T) { state=1; active = (active==="left"?"right":"left"); t=0; }

    draw();
    requestAnimationFrame(tick);
  }

  function thetaL(){
    if (state===0 && active==="left")return OUT.left  * (MAX_ANG * Math.cos(OMEGA*t)); 
    if (state!==0 && active==="left")return OUT.left  * (MAX_ANG * Math.sin(OMEGA*t)); 
    return 0;
  }
  function thetaR(){
    if (state===0 && active==="right")return OUT.right * (MAX_ANG * Math.cos(OMEGA*t));
    if (state!==0 && active==="right")return OUT.right * (MAX_ANG * Math.sin(OMEGA*t));
    return 0;
  }


  function drawPendulum(pivotX, theta){
    // falin festing til að halda á réttum stað
    let m = M.id();
    m = M.mul(m, M.t(pivotX, TOP_Y - L_TOP));
    m = M.mul(m, M.r(theta));

    // alvöru hreyfingar rod/súla
    gl.uniformMatrix3fv(u_matrix,false,m);
    bind(vbo);
    gl.drawArrays(gl.TRIANGLES, OFFSET_ROD/STRIDE, COUNT_ROD);

    let mb = M.mul(m, M.t(0, -L_ROD));
    mb = M.mul(mb, M.s(BOX, BOX));

    gl.uniformMatrix3fv(u_matrix,false,mb);
    bind(vboOutline);
    gl.drawArrays(gl.TRIANGLES, 0, COUNT_OUTLINE);

    gl.uniformMatrix3fv(u_matrix,false,mb);
    bind(vbo);
    gl.drawArrays(gl.TRIANGLES, OFFSET_FRONT/STRIDE, COUNT_FRONT);
    gl.drawArrays(gl.TRIANGLES, OFFSET_SIDE/STRIDE,  COUNT_SIDE);
    gl.drawArrays(gl.TRIANGLES, OFFSET_TOP/STRIDE,   COUNT_TOP);
  }

  function draw(){
    gl.clearColor(0.91,1.0,1.0,1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    drawPendulum(PIVOT_L, thetaL());
    drawPendulum(PIVOT_R, thetaR());
  }

  requestAnimationFrame(tick);
})();
