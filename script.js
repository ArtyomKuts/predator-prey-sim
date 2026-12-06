"use strict";

const CELL_SIZE = 4;
const STEP_MS = 83;
const POPULATION_LIMIT = 500;
const HISTORY_LENGTH = 240;
const COLORS = { prey: "#185b99", predator: "#aa331e" };

const controls = document.querySelector("#controls");
const parameters = document.querySelector("#parameters");
const startButton = document.querySelector("#start");
const pauseButton = document.querySelector("#pause");
const resetButton = document.querySelector("#reset");
const statusText = document.querySelector("#status");
const preyTotal = document.querySelector("#prey-total");
const predatorTotal = document.querySelector("#predator-total");

const field = document.querySelector("#field");
const fieldContext = field.getContext("2d");
const columns = field.width / CELL_SIZE;
const rows = field.height / CELL_SIZE;

const chart = document.querySelector("#chart");
const chartContext = chart.getContext("2d");

let simulation = null;
let timer = null;

function createAnimal() {
  return {
    x: Math.floor(Math.random() * columns),
    y: Math.floor(Math.random() * rows),
    hunger: 0,
  };
}

function readParameters() {
  const value = (name) => controls.elements.namedItem(name).valueAsNumber;
  return {
    preyCount: value("preyCount"),
    predatorCount: value("predatorCount"),
    preyBirth: value("preyBirth") / 100,
    predatorBirth: value("predatorBirth") / 100,
    hungerLimit: value("hungerLimit"),
    preyVision: value("preyVision"),
    predatorVision: value("predatorVision"),
  };
}

function createSimulation(settings) {
  return {
    settings,
    prey: Array.from({ length: settings.preyCount }, createAnimal),
    predators: Array.from({ length: settings.predatorCount }, createAnimal),
    step: 0,
    history: [],
  };
}

function move(animal, dx, dy) {
  const x = animal.x + dx;
  const y = animal.y + dy;
  if (x >= 0 && x < columns) animal.x = x;
  if (y >= 0 && y < rows) animal.y = y;
}

function randomDirection() {
  return Math.floor(Math.random() * 3) - 1;
}

function wander(animal) {
  move(animal, randomDirection(), randomDirection());
}

function distanceSquared(a, b) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

function nearestWithinRadius(animal, candidates, radius) {
  let closest = null;
  let closestDistance = radius ** 2;
  for (const candidate of candidates) {
    const distance = distanceSquared(animal, candidate);
    if (distance <= closestDistance && (closest === null || distance < closestDistance)) {
      closest = candidate;
      closestDistance = distance;
    }
  }
  return closest;
}

function moveRelativeTo(animal, target, flee) {
  if (!target || (animal.x === target.x && animal.y === target.y)) {
    wander(animal);
    return;
  }

  const dx = Math.sign(target.x - animal.x);
  const dy = Math.sign(target.y - animal.y);
  if (flee) {
    move(animal, dx === 0 ? randomDirection() : -dx, dy === 0 ? randomDirection() : -dy);
  } else {
    move(animal, dx, dy);
  }
}

function separateNeighbors(population) {
  for (let i = 0; i < population.length; i++) {
    for (let j = 0; j < i; j++) {
      if (distanceSquared(population[i], population[j]) <= 9) {
        wander(population[i]);
      }
    }
  }
}

function cellKey(animal) {
  return animal.y * columns + animal.x;
}

function feedAndApplyHunger(state) {
  const occupiedByPrey = new Set(state.prey.map(cellKey));
  const consumedCells = new Set();

  state.predators = state.predators.filter((predator) => {
    const position = cellKey(predator);
    if (occupiedByPrey.delete(position)) {
      consumedCells.add(position);
      predator.hunger = 0;
      return true;
    }

    predator.hunger++;
    const limit = state.settings.hungerLimit;
    const angle = (Math.PI / 2) * (predator.hunger / limit);
    const deathProbability = 1 - Math.cos(angle);
    return predator.hunger < limit && Math.random() >= deathProbability;
  });

  state.prey = state.prey.filter((animal) => !consumedCells.has(cellKey(animal)));
}

function reproduce(population, probability) {
  const attempts = Math.floor(population.length / 2);
  for (let i = 0; i < attempts && population.length < POPULATION_LIMIT; i++) {
    if (Math.random() < probability) population.push(createAnimal());
  }
}

function recordPopulation(state) {
  state.history.push({
    step: state.step,
    prey: state.prey.length,
    predators: state.predators.length,
  });
  if (state.history.length > HISTORY_LENGTH) state.history.shift();
}

function advance(state) {
  for (const animal of state.prey) {
    const hunter = nearestWithinRadius(animal, state.predators, state.settings.preyVision);
    moveRelativeTo(animal, hunter, true);
  }
  for (const predator of state.predators) {
    const target = nearestWithinRadius(predator, state.prey, state.settings.predatorVision);
    moveRelativeTo(predator, target, false);
  }
  separateNeighbors(state.predators);
  separateNeighbors(state.prey);
  feedAndApplyHunger(state);
  reproduce(state.prey, state.settings.preyBirth);
  reproduce(state.predators, state.settings.predatorBirth);
  state.step++;
  recordPopulation(state);
}

function drawPopulation(population, color) {
  fieldContext.fillStyle = color;
  for (const animal of population) {
    fieldContext.fillRect(animal.x * CELL_SIZE, animal.y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
  }
}

function drawChart(history) {
  const left = 45;
  const right = chart.width - 20;
  const top = 20;
  const bottom = chart.height - 36;
  const start = history[0]?.step ?? 0;
  const end = Math.max(start + 20, history.at(-1)?.step ?? 0);
  const xAt = (step) => left + (step - start) * (right - left) / (end - start);
  const yAt = (count) => bottom - count * (bottom - top) / POPULATION_LIMIT;

  chartContext.clearRect(0, 0, chart.width, chart.height);
  chartContext.font = "15px sans-serif";
  chartContext.fillStyle = "#354854";
  chartContext.strokeStyle = "#d7e1e6";
  chartContext.lineWidth = 1;
  chartContext.textAlign = "right";
  chartContext.textBaseline = "middle";
  for (let count = 0; count <= POPULATION_LIMIT; count += 100) {
    const y = yAt(count);
    chartContext.beginPath();
    chartContext.moveTo(left, y);
    chartContext.lineTo(right, y);
    chartContext.stroke();
    chartContext.fillText(count, left - 8, y);
  }

  chartContext.textBaseline = "top";
  chartContext.textAlign = "left";
  chartContext.fillText(start, left, bottom + 8);
  chartContext.textAlign = "right";
  chartContext.fillText(end, right, bottom + 8);
  chartContext.textAlign = "center";
  chartContext.fillText("Шаг модели", (left + right) / 2, bottom + 8);

  if (history.length === 0) return;

  for (const [key, color] of [["prey", COLORS.prey], ["predators", COLORS.predator]]) {
    chartContext.strokeStyle = color;
    chartContext.fillStyle = color;
    chartContext.lineWidth = 2;
    chartContext.beginPath();
    chartContext.moveTo(xAt(start), yAt(history[0][key]));
    for (const point of history.slice(1)) {
      chartContext.lineTo(xAt(point.step), yAt(point[key]));
    }
    chartContext.stroke();
    const latest = history.at(-1);
    chartContext.beginPath();
    chartContext.arc(xAt(latest.step), yAt(latest[key]), 3, 0, 2 * Math.PI);
    chartContext.fill();
  }
}

function render() {
  fieldContext.clearRect(0, 0, field.width, field.height);
  if (simulation) {
    drawPopulation(simulation.prey, COLORS.prey);
    drawPopulation(simulation.predators, COLORS.predator);
  }
  preyTotal.textContent = simulation?.prey.length ?? "—";
  predatorTotal.textContent = simulation?.predators.length ?? "—";
  drawChart(simulation?.history ?? []);
}

function stopTimer() {
  window.clearInterval(timer);
  timer = null;
}

controls.addEventListener("submit", (event) => {
  event.preventDefault();
  if (timer !== null) return;

  if (!simulation) {
    simulation = createSimulation(readParameters());
    recordPopulation(simulation);
    render();
  }
  parameters.disabled = true;
  startButton.disabled = true;
  pauseButton.disabled = false;
  resetButton.disabled = false;
  statusText.textContent = "Модель запущена.";
  timer = window.setInterval(() => {
    advance(simulation);
    render();
  }, STEP_MS);
});

pauseButton.addEventListener("click", () => {
  stopTimer();
  startButton.textContent = "Продолжить";
  startButton.disabled = false;
  pauseButton.disabled = true;
  statusText.textContent = "Пауза. Чтобы изменить параметры, сбросьте модель.";
});

resetButton.addEventListener("click", () => {
  stopTimer();
  simulation = null;
  parameters.disabled = false;
  startButton.textContent = "Запуск";
  startButton.disabled = false;
  pauseButton.disabled = true;
  resetButton.disabled = true;
  statusText.textContent = "Задайте параметры и запустите модель.";
  render();
});

render();
