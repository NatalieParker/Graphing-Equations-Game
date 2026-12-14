// Game state
const state = {
  level: 1,
  difficulty: 'easy',
  attempts: 0,
  solved: 0,
  currentLevel: null,
  isAnimating: false,
  hintPath: null,
  playerHistory: []
};

// Canvas setup
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Grid configuration
const gridConfig = {
  xMin: -2,
  xMax: 10,
  yMin: -2,
  yMax: 20,
  xScale: canvas.width / 12,
  yScale: canvas.height / 22
};

// DOM elements
const equationInput = document.getElementById('equationInput');
const runBtn = document.getElementById('runBtn');
const hintBtn = document.getElementById('hintBtn');
const nextLevelBtn = document.getElementById('nextLevelBtn');
const statusBox = document.getElementById('statusBox');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  generateLevel();
  setupEventListeners();
});

function setupEventListeners() {
  // Difficulty buttons
  document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.difficulty = btn.dataset.difficulty;
      state.level = 1;
      state.attempts = 0;
      state.solved = 0;
      updateStats();
      generateLevel();
    });
  });
  
  // Calculator buttons
  document.querySelectorAll('.calc-btn').forEach(btn => {
    if (btn.dataset.value) {
      btn.addEventListener('click', () => {
        equationInput.value += btn.dataset.value;
        equationInput.focus();
      });
    }
  });
  
  // Run button
  runBtn.addEventListener('click', runEquation);
  equationInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') runEquation();
  });
  
  // Hint button
  hintBtn.addEventListener('click', getHint);
  
  // Next level button
  nextLevelBtn.addEventListener('click', () => {
    state.level++;
    generateLevel();
  });
}

function clearCalc() {
  equationInput.value = '';
  equationInput.focus();
}

// Coordinate transformation
function toCanvasX(x) {
  return (x - gridConfig.xMin) * gridConfig.xScale;
}

function toCanvasY(y) {
  return canvas.height - (y - gridConfig.yMin) * gridConfig.yScale;
}

// Draw grid
function drawGrid() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // Grid lines (light graph paper tone)
  ctx.strokeStyle = 'rgba(207, 210, 225, 0.85)';
  ctx.lineWidth = 1;
  
  for (let x = gridConfig.xMin; x <= gridConfig.xMax; x++) {
    if (x === 0) continue;
    const canvasX = toCanvasX(x);
    ctx.beginPath();
    ctx.moveTo(canvasX, 0);
    ctx.lineTo(canvasX, canvas.height);
    ctx.stroke();
  }
  
  for (let y = gridConfig.yMin; y <= gridConfig.yMax; y++) {
    if (y === 0) continue;
    const canvasY = toCanvasY(y);
    ctx.beginPath();
    ctx.moveTo(0, canvasY);
    ctx.lineTo(canvas.width, canvasY);
    ctx.stroke();
  }
  
  // Axes
  ctx.strokeStyle = 'rgba(66, 66, 66, 0.72)';
  ctx.lineWidth = 2;
  
  // X-axis
  const y0 = toCanvasY(0);
  ctx.beginPath();
  ctx.moveTo(0, y0);
  ctx.lineTo(canvas.width, y0);
  ctx.stroke();
  
  // Y-axis
  const x0 = toCanvasX(0);
  ctx.beginPath();
  ctx.moveTo(x0, 0);
  ctx.lineTo(x0, canvas.height);
  ctx.stroke();
  
  // Axis labels
  ctx.fillStyle = 'rgba(105, 117, 184, 0.6)';
  ctx.font = '11px JetBrains Mono';
  ctx.fillText('x', canvas.width - 15, y0 - 8);
  ctx.fillText('y', x0 + 8, 15);
}

// Draw level elements
function drawLevel() {
  drawGrid();
  
  if (!state.currentLevel) return;
  
  // Draw obstacles (now circles)
  ctx.fillStyle = '#ff892e';
  ctx.strokeStyle = '#ff892e';
  ctx.lineWidth = 2;
  
  state.currentLevel.obstacles.forEach(obs => {
    const centerX = toCanvasX(obs.x);
    const centerY = toCanvasY(obs.y);
    // Convert radius from grid units to canvas pixels (use average of x and y scale)
    const radiusPixels = obs.radius * ((gridConfig.xScale + gridConfig.yScale) / 2);
    
    ctx.beginPath();
    ctx.arc(centerX, centerY, radiusPixels, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
  
  // Draw hint path if exists
  if (state.hintPath) {
    drawPath(state.hintPath, 'rgba(137, 185, 255, 0.45)', true);
  }
  
  // Draw goal
  const goalX = toCanvasX(state.currentLevel.goalX);
  const goalY = toCanvasY(state.currentLevel.goalY);
  
  ctx.shadowBlur = 0;
  ctx.shadowColor = '#312fc5';
  ctx.fillStyle = '#4070ff';
  ctx.beginPath();
  ctx.arc(goalX, goalY, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  
  // Goal label
  ctx.fillStyle = '#4070ff';
  ctx.font = 'bold 11px JetBrains Mono';
  ctx.fillText(`(${state.currentLevel.goalX}, ${state.currentLevel.goalY})`, goalX + 12, goalY - 8);
}

// Draw a path
function drawPath(equation, color, isDashed = false) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  
  if (isDashed) {
    ctx.setLineDash([8, 4]);
  } else {
    ctx.setLineDash([]);
  }
  
  ctx.beginPath();
  let started = false;
  
  for (let x = gridConfig.xMin; x <= gridConfig.xMax; x += 0.05) {
    try {
      const y = evaluateEquation(equation, x);
      if (!isFinite(y)) continue;
      
      const canvasX = toCanvasX(x);
      const canvasY = toCanvasY(y);
      
      if (!started) {
        ctx.moveTo(canvasX, canvasY);
        started = true;
      } else {
        ctx.lineTo(canvasX, canvasY);
      }
    } catch (e) {
      // Skip invalid points
    }
  }
  
  ctx.stroke();
  ctx.setLineDash([]);
}

// Normalize equation
function normalizeEquation(eq) {
  let normalized = eq.trim();
  
  // Handle special characters first
  normalized = normalized.replace(/×/g, '*');
  normalized = normalized.replace(/÷/g, '/');
  normalized = normalized.replace(/²/g, '^2');
  normalized = normalized.replace(/³/g, '^3');
  normalized = normalized.replace(/√/g, 'sqrt');
  normalized = normalized.replace(/π/g, 'pi');
  
  // Handle implicit multiplication
  // Numbers followed by variables: 2x -> 2*x (but not 2sin, that's handled below)
  normalized = normalized.replace(/(\d)([a-z])/gi, (match, num, letter) => {
    // Check if this is the start of a function name by looking ahead
    const restOfString = normalized.substring(normalized.indexOf(match) + match.length);
    const isFunction = /^[a-z]*\(/i.test(letter + restOfString);
    return isFunction ? match : num + '*' + letter;
  });
  
  // Closing parenthesis followed by anything: )x -> )*x, )2 -> )*2, )( -> )*(
  normalized = normalized.replace(/(\))([a-z\d\(])/gi, '$1*$2');
  
  // Number/variable followed by opening parenthesis: x( -> x*(, 2( -> 2*(
  // But NOT function( where function is sin, cos, sqrt, etc.
  normalized = normalized.replace(/(\d)(\()/g, '$1*$2'); // number before paren: 2( -> 2*(
  
  // For letters before parentheses, we need to check it's not a function
  // This regex uses negative lookbehind to exclude function names
  const funcPattern = /\b(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|sqrt|abs|log|ln|exp|ceil|floor|round|nthRoot)\(/gi;
  const functions = [];
  let tempNormalized = normalized;
  
  // Extract and protect function calls
  tempNormalized = tempNormalized.replace(funcPattern, (match) => {
    functions.push(match);
    return `__FUNC${functions.length - 1}__`;
  });
  
  // Now add implicit multiplication for remaining cases: x( -> x*(
  tempNormalized = tempNormalized.replace(/([a-z])(\()/gi, '$1*$2');
  
  // Restore function calls
  functions.forEach((func, i) => {
    tempNormalized = tempNormalized.replace(`__FUNC${i}__`, func);
  });
  
  return tempNormalized;
}

// Evaluate equation
function evaluateEquation(eq, xValue) {
  const normalized = normalizeEquation(eq);
  const scope = { x: xValue };
  return math.evaluate(normalized, scope);
}

// Check collision with obstacles
function checkCollision(equation) {
  for (let x = gridConfig.xMin; x <= gridConfig.xMax; x += 0.05) {
    try {
      const y = evaluateEquation(equation, x);
      if (!isFinite(y)) continue;
      
      for (const obs of state.currentLevel.obstacles) {
        if (x >= obs.x1 && x <= obs.x2 && y >= obs.y2 && y <= obs.y1) {
          return true;
        }
      }
    } catch (e) {
      // Continue
    }
  }
  return false;
}

// Check if path reaches goal
function checkGoalReached(equation) {
  const tolerance = 0.25;
  
  for (let x = gridConfig.xMin; x <= gridConfig.xMax; x += 0.02) {
    try {
      const y = evaluateEquation(equation, x);
      if (!isFinite(y)) continue;
      
      const dx = Math.abs(x - state.currentLevel.goalX);
      const dy = Math.abs(y - state.currentLevel.goalY);
      
      if (dx < tolerance && dy < tolerance) {
        return true;
      }
    } catch (e) {
      // Continue
    }
  }
  return false;
}

// Check if a single point collides with obstacles (now circles)
function pointCollidesWithObstacle(x, y) {
  for (const obs of state.currentLevel.obstacles) {
    // Calculate distance from point to circle center
    const dx = x - obs.x;
    const dy = y - obs.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    // Check if point is inside the circle
    if (distance <= obs.radius) {
      return true;
    }
  }
  return false;
}

// Animate character along path
async function animateCharacter(equation) {
  return new Promise((resolve) => {
    const points = [];
    
    for (let x = gridConfig.xMin; x <= gridConfig.xMax; x += 0.1) {
      try {
        const y = evaluateEquation(equation, x);
        if (isFinite(y)) {
          points.push({ x, y });
        }
      } catch (e) {
        // Skip
      }
    }
    
    let index = 0;
    let hitObstacle = false;
    
    const interval = setInterval(() => {
      if (index >= points.length || hitObstacle) {
        clearInterval(interval);
        resolve({ hitObstacle, stoppedAt: hitObstacle ? points[index - 1] : null });
        return;
      }
      
      // Check if current point hits an obstacle
      const currentPoint = points[index];
      if (pointCollidesWithObstacle(currentPoint.x, currentPoint.y)) {
        hitObstacle = true;
        // Draw one more time to show the collision point
        drawLevel();
        
        // Draw path up to collision point
        ctx.strokeStyle = 'rgba(66, 107, 255, 0.86)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        
        for (let i = 0; i < index; i++) {
          const canvasX = toCanvasX(points[i].x);
          const canvasY = toCanvasY(points[i].y);
          
          if (i === 0) {
            ctx.moveTo(canvasX, canvasY);
          } else {
            ctx.lineTo(canvasX, canvasY);
          }
        }
        ctx.stroke();
        
        // Draw character at collision point in red with explosion effect
        const currentX = toCanvasX(currentPoint.x);
        const currentY = toCanvasY(currentPoint.y);
        
        ctx.shadowBlur = 20;
        ctx.shadowColor = '#ed4747';
        ctx.fillStyle = '#ed4747';
        ctx.beginPath();
        ctx.arc(currentX, currentY, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        
        // Draw X mark
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(currentX - 4, currentY - 4);
        ctx.lineTo(currentX + 4, currentY + 4);
        ctx.moveTo(currentX + 4, currentY - 4);
        ctx.lineTo(currentX - 4, currentY + 4);
        ctx.stroke();
        
        return;
      }
      
      drawLevel();
      
      // Draw path up to current point
      ctx.strokeStyle = '#4070ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      
      for (let i = 0; i <= index; i++) {
        const canvasX = toCanvasX(points[i].x);
        const canvasY = toCanvasY(points[i].y);
        
        if (i === 0) {
          ctx.moveTo(canvasX, canvasY);
        } else {
          ctx.lineTo(canvasX, canvasY);
        }
      }
      ctx.stroke();
      
      // Draw character
      const currentX = toCanvasX(currentPoint.x);
      const currentY = toCanvasY(currentPoint.y);
      
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#4070ff';
      ctx.fillStyle = '#4070ff';
      ctx.beginPath();
      ctx.arc(currentX, currentY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      
      index++;
    }, 20);
  });
}

// Run equation
async function runEquation() {
  if (state.isAnimating) return;
  
  const equation = equationInput.value.trim();
  if (!equation) {
    showStatus('Please enter an equation', 'error');
    return;
  }
  
  // Clear hint
  state.hintPath = null;
  
  // Validate equation
  try {
    evaluateEquation(equation, 0);
  } catch (e) {
    showStatus('Invalid equation. Try something like: x^2, sin(x), or 2*x + 1', 'error');
    return;
  }
  
  state.attempts++;
  updateStats();
  
  // Animate
  state.isAnimating = true;
  runBtn.disabled = true;
  hintBtn.disabled = true;
  
  const result = await animateCharacter(equation);
  
  // Check if we hit an obstacle
  if (result.hitObstacle) {
    state.playerHistory.push({
      level: state.level,
      equation: equation,
      attempts: state.attempts,
      success: false
    });
    showStatus('💥 Collision! Your path hit an obstacle. Try a different curve.', 'error');
    state.isAnimating = false;
    runBtn.disabled = false;
    hintBtn.disabled = false;
    return;
  }
  
  // Check if goal reached
  if (checkGoalReached(equation)) {
    state.solved++;
    state.playerHistory.push({
      level: state.level,
      equation: equation,
      attempts: state.attempts,
      success: true
    });
    updateStats();
    showStatus('🎯 Goal reached! Excellent work!', 'success');
    nextLevelBtn.style.display = 'block';
    runBtn.disabled = true;
    hintBtn.disabled = true;
  } else {
    state.playerHistory.push({
      level: state.level,
      equation: equation,
      attempts: state.attempts,
      success: false
    });
    showStatus('Not quite there. The goal is out of reach with this equation.', 'error');
    state.isAnimating = false;
    runBtn.disabled = false;
    hintBtn.disabled = false;
  }
}

function isSolution(equation) {
  if (typeof equation !== 'string' || !equation.trim()) return false;

  const { goalX, goalY } = state.currentLevel;
  try {
    const compiled = math.compile(normalizeEquation(equation));
    const yAtGoal = compiled.evaluate({ x: goalX });
    if (!Number.isFinite(yAtGoal) || Math.abs(yAtGoal - goalY) >= 0.25) return false;
    // Check the whole graph at a finer interval than the character animation.
    for (let x = gridConfig.xMin; x <= gridConfig.xMax; x += 0.05) {
      const y = compiled.evaluate({ x });
      if (!Number.isFinite(y) || pointCollidesWithObstacle(x, y)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function findLocalSolution({ goalX, goalY }) {
  const offset = `(x - ${goalX})`;
  const candidates = [`${goalY}`, `(${goalY}/${goalX})*x`];

  for (const coefficient of [0.1, -0.1, 0.25, -0.25, 0.5, -0.5, 1, -1, 2, -2]) {
    candidates.push(`${goalY} + (${coefficient})*${offset}`);
    candidates.push(`${goalY} + (${coefficient})*${offset}^2`);
  }
  // Try curves that stay above or below obstacles until they approach the goal.
  for (const edgeY of [gridConfig.yMin - 1, gridConfig.yMax + 1]) {
    for (const width of [2, 1, 0.5, 0.25]) {
      candidates.push(`${goalY} + (${edgeY} - ${goalY})*${offset}^2/(${offset}^2 + ${width}^2)`);
    }
  }

  return candidates.find(isSolution);
}

async function getHint() {
  const level = state.currentLevel;
  if (!level || state.isAnimating) return;

  const hintUrl = document.querySelector('meta[name="hint-api"]')?.content;
  hintBtn.disabled = true;
  try {
    let equation;
    if (hintUrl) {
      showStatus('Thinking of a hint…', 'info');
      equation = await fetchGeminiHintEquation(hintUrl, {
        ...level,
        xMin: gridConfig.xMin,
        xMax: gridConfig.xMax,
        yMin: gridConfig.yMin,
        yMax: gridConfig.yMax
      }).catch(() => null);
    }
    if (state.currentLevel !== level || state.isAnimating) return;

    if (!isSolution(equation)) equation = findLocalSolution(level);
    if (!equation) {
      showStatus('No solution found for this layout. Try a curve around the obstacles.', 'info');
      return;
    }

    state.hintPath = equation;
    drawLevel();
    showStatus(`Solution shown as a dotted line. Try ${equation}`, 'info');
  } finally {
    if (state.currentLevel === level && !state.isAnimating) hintBtn.disabled = false;
  }
}

async function fetchGeminiHintEquation(url, level) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(level)
  });
  if (!response.ok) return null;

  const { equation } = await response.json();
  return equation;
}

// Procedural level generator
function generateLevel() {
  state.attempts = 0;
  state.hintPath = null;
  state.isAnimating = false;
  nextLevelBtn.style.display = 'none';
  runBtn.disabled = false;
  hintBtn.disabled = false;
  equationInput.value = '';
  statusBox.innerHTML = '';
  
  // Helper: check if two circles overlap
  function circlesOverlap(c1, c2) {
    const dx = c1.x - c2.x;
    const dy = c1.y - c2.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    return distance < (c1.radius + c2.radius);
  }
  
  // Helper: check if circle c1 is completely inside circle c2
  function circleCompletelyInside(c1, c2) {
    const dx = c1.x - c2.x;
    const dy = c1.y - c2.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    // c1 is completely inside c2 if distance + c1.radius <= c2.radius
    return (distance + c1.radius) <= c2.radius;
  }
  
  // Helper: check if obstacle is too close to goal (within 1 unit radius)
  function tooCloseToGoal(obstacle, goalX, goalY) {
    const dx = obstacle.x - goalX;
    const dy = obstacle.y - goalY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    // Obstacle center must be at least 1 + obstacle.radius away from goal
    return distance < (1 + obstacle.radius);
  }
  
  let goalX, goalY, obstacles;
  
  // Generate random goal with x > 4, y >= 0
  goalX = 4 + Math.random() * (gridConfig.xMax - 4);
  goalY = Math.random() * (gridConfig.yMax - 0);

  // Round to 1 decimal place
  goalX = Math.round(goalX * 10) / 10;
  goalY = Math.round(goalY * 10) / 10;
  
  obstacles = [];
  
  if (state.difficulty === 'easy') {
    // Easy: 0-2 obstacles, small radius
    const numObstacles = state.level <= 2 ? 0 : Math.min(2, Math.floor(state.level / 3));
    
    for (let i = 0; i < numObstacles; i++) {
      let attempts = 0;
      let validObstacle = null;
      
      while (attempts < 50 && !validObstacle) {
        const obs = {
          x: Math.random() * goalX,
          y: Math.random() * (gridConfig.yMax - 0),
          radius: 0.5 + Math.random() * 2.0  // radius 0.5 to 1.5
        };
        
        // Check constraints
        if (tooCloseToGoal(obs, goalX, goalY)) {
          attempts++;
          continue;
        }
        
        // Check not completely inside another obstacle
        let completelyInside = false;
        for (const existing of obstacles) {
          if (circleCompletelyInside(obs, existing) || circleCompletelyInside(existing, obs)) {
            completelyInside = true;
            break;
          }
        }
        
        if (!completelyInside) {
          validObstacle = obs;
        }
        attempts++;
      }
      
      if (validObstacle) {
        obstacles.push(validObstacle);
      }
    }
    
  } else if (state.difficulty === 'medium') {
    // Medium: 2-4 obstacles, medium radius
    const numObstacles = 2 + Math.min(2, Math.floor(state.level / 2));
    
    for (let i = 0; i < numObstacles; i++) {
      let attempts = 0;
      let validObstacle = null;
      
      while (attempts < 50 && !validObstacle) {
        const obs = {
          x: Math.random() * goalX,
          y: Math.random() * (gridConfig.yMax - 0),
          radius: 0.7 + Math.random() * 1.3  // radius 0.7 to 2.0
        };
        
        if (tooCloseToGoal(obs, goalX, goalY)) {
          attempts++;
          continue;
        }
        
        let completelyInside = false;
        for (const existing of obstacles) {
          if (circleCompletelyInside(obs, existing) || circleCompletelyInside(existing, obs)) {
            completelyInside = true;
            break;
          }
        }
        
        if (!completelyInside) {
          validObstacle = obs;
        }
        attempts++;
      }
      
      if (validObstacle) {
        obstacles.push(validObstacle);
      }
    }
    
  } else {
    // Hard: 4-6 obstacles
    const numObstacles = 4 + Math.min(2, Math.floor(state.level / 2));
    
    // First obstacle: small one close to y-axis to block linear paths
    // This should be at the goal's Y coordinate, somewhere between x=0 and x=2
    let linearBlocker = null;
    let attempts = 0;
    
    while (attempts < 50 && !linearBlocker) {
      const obs = {
        x: 0 + Math.random() * 2,  // x between -1 and 2
        y: goalY,  // Same Y as goal
        radius: 0.5  // Small radius, about 1 unit diameter
      };
      
      if (!tooCloseToGoal(obs, goalX, goalY)) {
        linearBlocker = obs;
      }
      attempts++;
    }
    
    if (linearBlocker) {
      obstacles.push(linearBlocker);
    }
    
    // Generate remaining obstacles
    for (let i = obstacles.length; i < numObstacles; i++) {
      let attempts = 0;
      let validObstacle = null;
      
      while (attempts < 50 && !validObstacle) {
        const obs = {
          x: Math.random() * goalX,
          y: Math.random() * (gridConfig.yMax - 0),
          radius: 0.8 + Math.random() * 1.5  // radius 0.8 to 2.3
        };
        
        if (tooCloseToGoal(obs, goalX, goalY)) {
          attempts++;
          continue;
        }
        
        let completelyInside = false;
        for (const existing of obstacles) {
          if (circleCompletelyInside(obs, existing) || circleCompletelyInside(existing, obs)) {
            completelyInside = true;
            break;
          }
        }
        
        if (!completelyInside) {
          validObstacle = obs;
        }
        attempts++;
      }
      
      if (validObstacle) {
        obstacles.push(validObstacle);
      }
    }
  }
  
  state.currentLevel = {
    goalX: goalX,
    goalY: goalY,
    obstacles: obstacles
  };
  
  drawLevel();
  updateStats();
  showStatus(`Level ${state.level} - Reach (${state.currentLevel.goalX}, ${state.currentLevel.goalY})`, 'info');
}

// Show status message
function showStatus(message, type) {
  const status = document.createElement('div');
  status.className = `status-box status-${type}`;
  status.textContent = message;
  statusBox.replaceChildren(status);
}

// Update stats display
function updateStats() {
  document.getElementById('levelNum').textContent = state.level;
  document.getElementById('attempts').textContent = state.attempts;
  document.getElementById('solved').textContent = state.solved;
}
