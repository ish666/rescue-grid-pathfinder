// Rescue Grid Pathfinder – vanilla JS
const gridEl = document.getElementById('grid');
const rowsEl = document.getElementById('rows');
const colsEl = document.getElementById('cols');
const resizeBtn = document.getElementById('resize');
const toolEl = document.getElementById('tool');
const algoEl = document.getElementById('algo');
const runBtn = document.getElementById('run');
const stepBtn = document.getElementById('step');
const clearBtn = document.getElementById('clearAll');
const clearPathBtn = document.getElementById('clearPath');
const randomMazeBtn = document.getElementById('randomMaze');
const saveBtn = document.getElementById('save');
const loadBtn = document.getElementById('load');

const CELL = { EMPTY:0, WALL:1, START:2, GOAL:3, FLOOD:4, VISITED:5, PATH:6 };
let R = parseInt(rowsEl.value,10), C = parseInt(colsEl.value,10);
let grid = [];
let start = null;
let goals = new Set(); // store as "r,c"
let dragging = false;

function key(r,c){ return r+','+c; }
function inb(r,c){ return r>=0 && c>=0 && r<R && c<C; }

function createGrid(r=R,c=C){
  R=r; C=c;
  grid = Array.from({length:R},()=>Array(C).fill(CELL.EMPTY));
  start = null; goals.clear();
  renderGrid();
}
function renderGrid(){
  gridEl.style.setProperty('--rows', R);
  gridEl.style.setProperty('--cols', C);
  gridEl.innerHTML='';
  for(let i=0;i<R;i++){
    for(let j=0;j<C;j++){
      const div = document.createElement('div');
      div.className = 'cell';
      div.dataset.r = i; div.dataset.c = j;
      decorate(div,i,j);
      gridEl.appendChild(div);
    }
  }
}
function decorate(div,i,j){
  div.classList.remove('wall','start','goal','flood','visited','path');
  switch(grid[i][j]){
    case CELL.WALL: div.classList.add('wall'); break;
    case CELL.START: div.classList.add('start'); break;
    case CELL.GOAL: div.classList.add('goal'); break;
    case CELL.FLOOD: div.classList.add('flood'); break;
    case CELL.VISITED: div.classList.add('visited'); break;
    case CELL.PATH: div.classList.add('path'); break;
  }
}

function setCell(i,j,type){
  // Enforce single start
  if(type===CELL.START){
    if(start){ grid[start.r][start.c]=CELL.EMPTY; updateCell(start.r,start.c); }
    start = {r:i,c:j};
  }
  if(type===CELL.GOAL){ goals.add(key(i,j)); }
  if(type===CELL.EMPTY || type===CELL.WALL || type===CELL.FLOOD){
    if(goals.has(key(i,j))) goals.delete(key(i,j));
    if(start && start.r===i && start.c===j) start = null;
  }
  grid[i][j]=type;
  updateCell(i,j);
}
function updateCell(i,j){
  const idx = i*C + j;
  decorate(gridEl.children[idx], i, j);
}

function clearPathOnly(){
  for(let i=0;i<R;i++){
    for(let j=0;j<C;j++){
      if(grid[i][j]===CELL.VISITED || grid[i][j]===CELL.PATH){
        grid[i][j]=CELL.EMPTY; updateCell(i,j);
      }
    }
  }
}
function clearAll(){
  for(let i=0;i<R;i++) for(let j=0;j<C;j++){ grid[i][j]=CELL.EMPTY; }
  start=null; goals.clear(); renderGrid();
}
function randomMaze(){
  clearAll();
  for(let i=0;i<R;i++){
    for(let j=0;j<C;j++){
      if(Math.random()<0.22) grid[i][j]=CELL.WALL;
      else if(Math.random()<0.04) grid[i][j]=CELL.FLOOD;
    }
  }
  // place start & few goals
  const sr = Math.floor(Math.random()*R), sc = Math.floor(Math.random()*C);
  setCell(sr,sc,CELL.START);
  for(let k=0;k<3;k++){
    const gr = Math.floor(Math.random()*R), gc = Math.floor(Math.random()*C);
    if(grid[gr][gc]===CELL.EMPTY) setCell(gr,gc,CELL.GOAL);
  }
  renderGrid();
}

function weight(i,j){
  if(grid[i][j]===CELL.FLOOD) return 5; // flood penalty
  return 1;
}
function neighbors(i,j){
  const d=[[1,0],[-1,0],[0,1],[0,-1]]; // 4-dir
  const out=[];
  for(const [di,dj] of d){
    const ni=i+di, nj=j+dj;
    if(!inb(ni,nj)) continue;
    if(grid[ni][nj]===CELL.WALL) continue;
    out.push([ni,nj]);
  }
  return out;
}
function heuristic(i,j,goalsArr){
  // Use min Manhattan to any goal
  let best=Infinity;
  for(const [gr,gc] of goalsArr){
    const d=Math.abs(gr-i)+Math.abs(gc-j);
    if(d<best) best=d;
  }
  return best;
}

function runSearch(stepMode=false){
  if(!start || goals.size===0){ alert('Place a start and at least one goal.'); return; }
  clearPathOnly();
  const goalsArr=[...goals].map(s=>s.split(',').map(Number));
  const algo=algoEl.value;

  // PriorityQueue implemented with binary heap
  class PQ{
    constructor(){ this.arr=[]; }
    push(node,prio){ this.arr.push({node,prio}); this._up(this.arr.length-1); }
    _up(i){ const a=this.arr; while(i>0){ const p=Math.floor((i-1)/2); if(a[p].prio<=a[i].prio) break; [a[p],a[i]]=[a[i],a[p]]; i=p; } }
    pop(){ const a=this.arr; if(a.length===0) return null; const top=a[0]; const last=a.pop(); if(a.length>0){ a[0]=last; this._down(0); } return top.node; }
    _down(i){ const a=this.arr; const n=a.length; while(true){ let l=2*i+1,r=2*i+2,b=i; if(l<n && a[l].prio<a[b].prio) b=l; if(r<n && a[r].prio<a[b].prio) b=r; if(b===i) break; [a[b],a[i]]=[a[i],a[b]]; i=b; } }
    get size(){ return this.arr.length; }
  }

  const came=new Map();
  const dist=Array.from({length:R},()=>Array(C).fill(Infinity));
  const visitedMark=[];

  const startKey=key(start.r,start.c);
  dist[start.r][start.c]=0;

  let frontier;
  if(algo==='bfs'){
    frontier=[ [start.r,start.c] ]; // queue as array
  }else{
    frontier=new PQ();
    const h = heuristic(start.r,start.c,goalsArr);
    frontier.push([start.r,start.c], (algo==='dijkstra'?0: h) );
  }

  function reconstruct(endR,endC){
    // mark path
    let cur=key(endR,endC);
    while(came.has(cur)){
      const [pi,pj]=came.get(cur);
      if(!(pi===start.r && pj===start.c)){
        grid[pi][pj]=CELL.PATH; updateCell(pi,pj);
      }
      cur=key(pi,pj);
    }
  }

  const stepper = ()=>{
    if(algo==='bfs'){
      if(frontier.length===0) return {done:true};
      const [i,j]=frontier.shift();
      // check goal
      if(goals.has(key(i,j))){
        reconstruct(i,j); return {done:true};
      }
      for(const [ni,nj] of neighbors(i,j)){
        const nd=dist[i][j]+1;
        if(nd<dist[ni][nj]){
          dist[ni][nj]=nd;
          came.set(key(ni,nj),[i,j]);
          frontier.push([ni,nj]);
          if(grid[ni][nj]===CELL.EMPTY) { grid[ni][nj]=CELL.VISITED; updateCell(ni,nj); }
        }
      }
      return {done:false};
    }else{
      if(frontier.size===0) return {done:true};
      const [i,j]=frontier.pop();
      if(goals.has(key(i,j))){
        reconstruct(i,j); return {done:true};
      }
      for(const [ni,nj] of neighbors(i,j)){
        const w=weight(ni,nj);
        const nd=dist[i][j]+w;
        if(nd<dist[ni][nj]){
          dist[ni][nj]=nd;
          came.set(key(ni,nj),[i,j]);
          const h = (algo==='dijkstra') ? 0 : heuristic(ni,nj,goalsArr);
          frontier.push([ni,nj], nd + h);
          if(grid[ni][nj]===CELL.EMPTY) { grid[ni][nj]=CELL.VISITED; updateCell(ni,nj); }
        }
      }
      return {done:false};
    }
  };

  if(stepMode){
    if(window._stepper) clearInterval(window._stepper);
    window._step = stepper;
    const res = window._step();
    return;
  }else{
    // animate
    if(window._stepper) clearInterval(window._stepper);
    window._stepper = setInterval(()=>{
      const r = stepper();
      if(!r || r.done){
        clearInterval(window._stepper);
      }
    }, 10);
  }
}

// EVENTS
gridEl.addEventListener('mousedown', e=>{
  const target = e.target.closest('.cell'); if(!target) return;
  dragging = true;
  e.preventDefault();
  paint(target, e);
});
gridEl.addEventListener('contextmenu', e=> e.preventDefault());
gridEl.addEventListener('mouseup', ()=> dragging=false);
gridEl.addEventListener('mouseleave', ()=> dragging=false);
gridEl.addEventListener('mousemove', e=>{
  if(!dragging) return;
  const target = document.elementFromPoint(e.clientX,e.clientY)?.closest('.cell');
  if(target && gridEl.contains(target)) paint(target, e);
});

function paint(target, e){
  const i = +target.dataset.r, j = +target.dataset.c;
  const right = (e.button===2) || (e.buttons===2);
  const tool = right ? 'erase' : toolEl.value;
  if(tool==='erase') setCell(i,j,CELL.EMPTY);
  else if(tool==='wall') setCell(i,j,CELL.WALL);
  else if(tool==='start') setCell(i,j,CELL.START);
  else if(tool==='goal') setCell(i,j,CELL.GOAL);
  else if(tool==='flood') setCell(i,j,CELL.FLOOD);
}

resizeBtn.addEventListener('click', ()=>{
  const r = Math.max(5, Math.min(100, parseInt(rowsEl.value,10)||25));
  const c = Math.max(5, Math.min(100, parseInt(colsEl.value,10)||35));
  createGrid(r,c);
});

runBtn.addEventListener('click', ()=> runSearch(false));
stepBtn.addEventListener('click', ()=> runSearch(true));
clearBtn.addEventListener('click', clearAll);
clearPathBtn.addEventListener('click', clearPathOnly);
randomMazeBtn.addEventListener('click', randomMaze);

// Save/Load
saveBtn.addEventListener('click', ()=>{
  const payload = { R, C, grid, start, goals: [...goals] };
  const blob = new Blob([JSON.stringify(payload)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'rescue-grid-map.json';
  a.click();
  URL.revokeObjectURL(a.href);
});
loadBtn.addEventListener('click', ()=>{
  const inp = document.createElement('input');
  inp.type='file'; inp.accept='.json,application/json';
  inp.onchange = ()=>{
    const file = inp.files[0];
    const fr = new FileReader();
    fr.onload = ()=>{
      try{
        const data = JSON.parse(fr.result);
        createGrid(data.R, data.C);
        grid = data.grid;
        start = data.start;
        goals = new Set(data.goals||[]);
        renderGrid();
      }catch(e){ alert('Invalid map file'); }
    };
    fr.readAsText(file);
  };
  inp.click();
});

// INIT
createGrid();
