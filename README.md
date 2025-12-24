# Orbital Mining Operations

A space exploration and mining management game demonstrating causal learning principles.

## Features

- 🚀 Fly your ship through space to collect heritage data from historic spacecraft disasters
- ⛏️ Manage mining stations across three orbital zones (LEO, MEO, GEO)
- 📊 Build causal models using historical data to predict catastrophic failures
- ⚠️ Make critical decisions during anomalies with varying levels of confidence
- 🎯 Balance risk vs reward when managing mining operations

## How to Play

### Controls
- **WASD / Arrow Keys**: Move your ship
- **Space**: Activate shield (3 second duration)

### Gameplay
1. Start with Station Alpha in Low Earth Orbit generating revenue
2. Fly to glowing satellites to collect heritage data from historical spacecraft disasters
3. When anomalies occur, make decisions based on your confidence level:
   - **Shutdown**: Safe but lose revenue
   - **Reduce Operations**: Medium risk, reduced revenue loss
   - **Continue**: High risk without data (70% catastrophic), low risk with data (15%)
4. Unlock additional mining stations as you earn revenue
5. Collect all 5 heritage data packs to maximize your causal learning confidence (85% vs 20%)

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Causal Learning Demonstration

This game demonstrates how historical data improves decision-making under uncertainty. Without heritage data, your confidence in predicting catastrophic events is only 20%, with a 70% risk of catastrophic failure. With matching historical data, confidence rises to 85% and catastrophic risk drops to just 15%.
