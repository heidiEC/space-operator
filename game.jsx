import React, { useState, useEffect, useRef } from 'react';
import { Satellite, Flame, Zap, Wind, AlertTriangle, CheckCircle, Shield } from 'lucide-react';

const CANVAS_WIDTH = 1200;
const CANVAS_HEIGHT = 800;
const PLAYER_SIZE = 20;
const PLAYER_SPEED = 300;
const GRAVEYARD_SIZE = 40;
const GRAVEYARD_COLLECT_RADIUS = 50;

const ORBITS = {
    LEO: { name: 'Low Earth Orbit', y: 150, color: '#00ffff', revenue: 150, threatFreq: 2000 },
    MEO: { name: 'Medium Earth Orbit', y: 400, color: '#ffaa00', revenue: 100, threatFreq: 3500 },
    GEO: { name: 'Geostationary Orbit', y: 650, color: '#ff4444', revenue: 80, threatFreq: 5000 }
};

const MINING_STATIONS = [
    { id: 'alpha', name: 'Station Alpha', orbit: 'LEO', position: { x: 300, y: 150 }, unlockCost: 0, unlockRevenue: 0 },
    { id: 'beta', name: 'Station Beta', orbit: 'MEO', position: { x: 600, y: 400 }, unlockCost: 2000, unlockRevenue: 3000 },
    { id: 'gamma', name: 'Station Gamma', orbit: 'GEO', position: { x: 900, y: 650 }, unlockCost: 3000, unlockRevenue: 8000 }
];

const GRAVEYARDS = [
    {
        id: 'mir',
        name: 'MIR Space Station',
        location: 'South Pacific Ocean Impact Zone',
        year: '2001',
        position: { x: 200, y: 600 },
        datapack: {
            name: 'Mir Fire Incident Data',
            type: 'thermal',
            icon: Flame,
            color: '#ff4444',
            description: 'Thermal runaway patterns from 1997 fire'
        }
    },
    {
        id: 'hubble',
        name: 'Hubble Graveyard Orbit',
        location: 'LEO Disposal Zone',
        year: '1990-2020',
        position: { x: 900, y: 200 },
        datapack: {
            name: 'Hubble Solar Storm Log',
            type: 'radiation',
            icon: Zap,
            color: '#ffaa00',
            description: 'Solar radiation event responses'
        }
    },
    {
        id: 'vanguard',
        name: 'Vanguard 1 (1958)',
        location: 'Still in Orbit',
        year: '1958-Present',
        position: { x: 600, y: 400 },
        datapack: {
            name: 'Vanguard Debris Logs',
            type: 'debris',
            icon: Wind,
            color: '#00ffff',
            description: 'Orbital debris collision data'
        }
    },
    {
        id: 'skylab',
        name: 'Skylab',
        location: 'Crashed 1979',
        year: '1973-1979',
        position: { x: 300, y: 150 },
        datapack: {
            name: 'Skylab Power Failure Data',
            type: 'power',
            icon: Zap,
            color: '#ff8844',
            description: 'Power system anomaly records'
        }
    },
    {
        id: 'salyut',
        name: 'Salyut 7',
        location: 'Reentry 1991',
        year: '1982-1991',
        position: { x: 1000, y: 650 },
        datapack: {
            name: 'Salyut Coolant Crisis',
            type: 'thermal',
            icon: Flame,
            color: '#44ffff',
            description: 'Cooling system failure patterns'
        }
    }
];

export default function SpaceGraveyardGame() {
    const canvasRef = useRef(null);
    const keysPressed = useRef({});

    // Game state
    const [gamePhase, setGamePhase] = useState('exploration');
    const [player, setPlayer] = useState({ x: 100, y: 100, health: 100, shield: false, shieldTime: 0 });
    const [collectedData, setCollectedData] = useState([]);
    const [miningStations, setMiningStations] = useState(
        MINING_STATIONS.map((s, idx) => ({
            ...s,
            active: idx === 0, // LEO starts active
            unlocked: idx === 0, // LEO starts unlocked
            health: 100,
            revenue: 0,
            totalRevenue: 0,
            mode: idx === 0 ? 'running' : 'locked', // locked, offline, running, reduced, shutdown, destroyed
            threats: []
        }))
    );
    const [threats, setThreats] = useState([]);
    const [eventLog, setEventLog] = useState([]);
    const [credits, setCredits] = useState(5000);
    const [nearbyGraveyard, setNearbyGraveyard] = useState(null);
    const [activeAnomaly, setActiveAnomaly] = useState(null);
    const [gameTime, setGameTime] = useState(0);
    const [deaths, setDeaths] = useState(0);
    const [score, setScore] = useState({ hit: 0, dodged: 0 });

    const hasDataType = (type) => collectedData.some(d => d.type === type);

    const addLog = (message, type = 'info') => {
        setEventLog(prev => [...prev.slice(-5), { message, type, time: Date.now() }]);
    };

    const activateShield = () => {
        if (player.shield) return;
        setPlayer(prev => ({ ...prev, shield: true, shieldTime: 3 }));
        addLog('Shield activated!', 'success');
    };

    const collectGraveyard = (graveyard) => {
        if (collectedData.some(d => d.name === graveyard.datapack.name)) return;

        setCollectedData(prev => [...prev, graveyard.datapack]);
        addLog(`Collected: ${graveyard.datapack.name}`, 'success');
    };

    const unlockStation = (stationId) => {
        const stationDef = MINING_STATIONS.find(s => s.id === stationId);
        if (credits < stationDef.unlockCost) return;

        setMiningStations(prev => prev.map(s =>
            s.id === stationId ? { ...s, unlocked: true, active: true, mode: 'running' } : s
        ));
        setCredits(prev => prev - stationDef.unlockCost);
        addLog(`Unlocked ${stationDef.name}!`, 'success');
    };

    const handleAnomalyDecision = (decision) => {
        if (!activeAnomaly) return;

        const station = miningStations.find(s => s.id === activeAnomaly.stationId);
        const hasRelevantData = hasDataType(activeAnomaly.type);
        const confidence = hasRelevantData ? 85 : 20;

        let outcome = { success: false, damage: 0, revenueLoss: 0 };

        if (decision === 'shutdown') {
            // Safe but loses revenue
            outcome.revenueLoss = activeAnomaly.duration * ORBITS[station.orbit].revenue;
            outcome.success = true;
            outcome.damage = 0;
            setMiningStations(prev => prev.map(s =>
                s.id === activeAnomaly.stationId ? { ...s, mode: 'shutdown' } : s
            ));
            setTimeout(() => {
                setMiningStations(prev => prev.map(s =>
                    s.id === activeAnomaly.stationId ? { ...s, mode: 'running' } : s
                ));
                addLog(`${station.name} operations resumed`, 'info');
            }, activeAnomaly.duration * 1000);
            addLog(`${station.name} shutdown -${outcome.revenueLoss} credits`, 'warning');
        } else if (decision === 'reduced') {
            // Middle ground
            outcome.revenueLoss = (activeAnomaly.duration * ORBITS[station.orbit].revenue) * 0.5;
            const riskLevel = hasRelevantData ? 0.2 : 0.6;
            if (Math.random() < riskLevel) {
                outcome.damage = activeAnomaly.severity * 0.3;
                addLog(`${station.name} took minor damage -${Math.round(outcome.damage)}HP`, 'warning');
            } else {
                outcome.success = true;
            }
            setMiningStations(prev => prev.map(s =>
                s.id === activeAnomaly.stationId ? { ...s, mode: 'reduced' } : s
            ));
            setTimeout(() => {
                setMiningStations(prev => prev.map(s =>
                    s.id === activeAnomaly.stationId ? { ...s, mode: 'running' } : s
                ));
            }, activeAnomaly.duration * 1000);
            addLog(`${station.name} reduced ops -${Math.round(outcome.revenueLoss)} credits`, 'warning');
        } else if (decision === 'continue') {
            // Risk it all
            const catastrophicRisk = hasRelevantData ? 0.15 : 0.7;
            if (Math.random() < catastrophicRisk) {
                // CATASTROPHIC FAILURE
                outcome.damage = 100;
                outcome.revenueLoss = 5000;
                setMiningStations(prev => prev.map(s =>
                    s.id === activeAnomaly.stationId ? { ...s, health: 0, mode: 'destroyed', active: false } : s
                ));
                addLog(`🚨 CATASTROPHIC ${activeAnomaly.catastrophicEvent}! ${station.name} DESTROYED!`, 'critical');
            } else {
                outcome.success = true;
                addLog(`${station.name} continued safely`, 'success');
            }
        }

        setCredits(prev => prev - outcome.revenueLoss);
        if (outcome.damage > 0 && outcome.damage < 100) {
            setMiningStations(prev => prev.map(s =>
                s.id === activeAnomaly.stationId ? { ...s, health: Math.max(0, s.health - outcome.damage) } : s
            ));
        }

        setActiveAnomaly(null);
    };

    // Keyboard input handling
    useEffect(() => {
        const handleKeyDown = (e) => {
            keysPressed.current[e.key.toLowerCase()] = true;

            // Shield activation with Space
            if (e.key === ' ') {
                e.preventDefault();
                activateShield();
            }
        };

        const handleKeyUp = (e) => {
            keysPressed.current[e.key.toLowerCase()] = false;
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, [player.shield]);

    // Main game loop
    useEffect(() => {
        if (gamePhase !== 'exploration' || !canvasRef.current) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        let animationId;
        let lastTime = Date.now();

        const render = () => {
            const now = Date.now();
            const delta = (now - lastTime) / 1000;
            lastTime = now;

            // Update game time and generate revenue
            setGameTime(prev => prev + delta);

            // Calculate total revenue from all unlocked, running stations
            let totalDeltaRevenue = 0;
            setMiningStations(prev => {
                return prev.map(s => {
                    // Only generate revenue if unlocked AND in running/reduced mode
                    if (s.unlocked && s.mode === 'running') {
                        const revenue = ORBITS[s.orbit].revenue * delta;
                        totalDeltaRevenue += revenue;
                        return { ...s, revenue: s.revenue + revenue, totalRevenue: s.totalRevenue + revenue };
                    } else if (s.unlocked && s.mode === 'reduced') {
                        const revenue = ORBITS[s.orbit].revenue * delta * 0.5;
                        totalDeltaRevenue += revenue;
                        return { ...s, revenue: s.revenue + revenue, totalRevenue: s.totalRevenue + revenue };
                    }
                    return s;
                });
            });

            // Update credits once with total revenue
            if (totalDeltaRevenue > 0) {
                setCredits(c => c + totalDeltaRevenue);
            }

            // Update player position based on input
            setPlayer(prev => {
                let newX = prev.x;
                let newY = prev.y;
                let newShieldTime = prev.shieldTime;

                // Movement
                const speed = PLAYER_SPEED * delta;
                if (keysPressed.current['w'] || keysPressed.current['arrowup']) newY -= speed;
                if (keysPressed.current['s'] || keysPressed.current['arrowdown']) newY += speed;
                if (keysPressed.current['a'] || keysPressed.current['arrowleft']) newX -= speed;
                if (keysPressed.current['d'] || keysPressed.current['arrowright']) newX += speed;

                // Clamp to canvas bounds
                newX = Math.max(PLAYER_SIZE, Math.min(CANVAS_WIDTH - PLAYER_SIZE, newX));
                newY = Math.max(PLAYER_SIZE, Math.min(CANVAS_HEIGHT - PLAYER_SIZE, newY));

                // Update shield timer
                if (prev.shield) {
                    newShieldTime = Math.max(0, prev.shieldTime - delta);
                    if (newShieldTime <= 0) {
                        addLog('Shield depleted', 'info');
                        return { ...prev, x: newX, y: newY, shield: false, shieldTime: 0 };
                    }
                }

                return { ...prev, x: newX, y: newY, shieldTime: newShieldTime };
            });

            // Check graveyard proximity
            let closestGraveyard = null;
            let closestDist = GRAVEYARD_COLLECT_RADIUS;

            GRAVEYARDS.forEach(grave => {
                const dist = Math.hypot(player.x - grave.position.x, player.y - grave.position.y);
                if (dist < closestDist && !collectedData.some(d => d.name === grave.datapack.name)) {
                    closestGraveyard = grave;
                    closestDist = dist;
                }
            });

            setNearbyGraveyard(closestGraveyard);

            // Auto-collect if very close
            if (closestGraveyard && closestDist < 30) {
                collectGraveyard(closestGraveyard);
            }

            // Check if stations should be unlockable
            setMiningStations(prev => prev.map(s => {
                if (!s.unlocked) {
                    // Check if we've met revenue requirement
                    const totalEarned = miningStations.reduce((sum, station) => sum + station.totalRevenue, 0);
                    if (totalEarned >= s.unlockRevenue && credits >= s.unlockCost) {
                        // Station can now be unlocked
                    }
                }
                return s;
            }));

            // Update threats
            setThreats(prev => {
                const updated = prev.map(threat => {
                    const newThreat = { ...threat };

                    // Move toward player
                    const angle = Math.atan2(player.y - threat.y, player.x - threat.x);
                    newThreat.x += Math.cos(angle) * threat.speed * delta * 60;
                    newThreat.y += Math.sin(angle) * threat.speed * delta * 60;

                    // Check collision with player
                    const dist = Math.hypot(player.x - newThreat.x, player.y - newThreat.y);
                    if (dist < 25 && !newThreat.hit) {
                        newThreat.hit = true;

                        if (player.shield) {
                            addLog(`Shield blocked ${threat.name}!`, 'success');
                            setScore(s => ({ ...s, dodged: s.dodged + 1 }));
                        } else {
                            const damage = threat.damage || 15;
                            setPlayer(p => ({ ...p, health: Math.max(0, p.health - damage) }));
                            addLog(`Hit by ${threat.name} -${damage}HP`, 'critical');
                            setScore(s => ({ ...s, hit: s.hit + 1 }));
                        }
                    }

                    return newThreat;
                });

                // Remove threats that hit or are off-screen
                return updated.filter(t => {
                    if (t.hit) return false;
                    return t.x > -50 && t.x < CANVAS_WIDTH + 50 &&
                           t.y > -50 && t.y < CANVAS_HEIGHT + 50;
                });
            });

            // Clear canvas
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Draw stars
            for (let i = 0; i < 200; i++) {
                const x = (i * 47) % canvas.width;
                const y = (i * 73) % canvas.height;
                ctx.fillStyle = '#ffffff';
                ctx.globalAlpha = 0.3 + (Math.sin(now * 0.001 + i) * 0.2);
                ctx.fillRect(x, y, 2, 2);
            }
            ctx.globalAlpha = 1;

            // Draw orbital lanes
            Object.entries(ORBITS).forEach(([key, orbit]) => {
                ctx.strokeStyle = orbit.color;
                ctx.lineWidth = 1;
                ctx.globalAlpha = 0.2;
                ctx.setLineDash([10, 10]);
                ctx.beginPath();
                ctx.moveTo(0, orbit.y);
                ctx.lineTo(CANVAS_WIDTH, orbit.y);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.globalAlpha = 1;

                // Label
                ctx.fillStyle = orbit.color;
                ctx.font = '10px monospace';
                ctx.globalAlpha = 0.5;
                ctx.fillText(orbit.name, 10, orbit.y - 5);
                ctx.globalAlpha = 1;
            });

            // Draw mining stations
            miningStations.forEach(station => {
                ctx.save();
                ctx.translate(station.position.x, station.position.y);

                const orbit = ORBITS[station.orbit];

                if (station.mode === 'locked') {
                    // Locked station - show as dark outline
                    ctx.strokeStyle = '#444444';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([5, 5]);
                    ctx.globalAlpha = 0.3;
                    ctx.strokeRect(-25, -25, 50, 50);
                    ctx.setLineDash([]);

                    // Lock icon
                    ctx.fillStyle = '#666666';
                    ctx.font = '20px monospace';
                    ctx.textAlign = 'center';
                    ctx.fillText('🔒', 0, 8);
                    ctx.textAlign = 'left';
                    ctx.globalAlpha = 1;
                } else if (station.mode === 'destroyed') {
                    // Destroyed station
                    ctx.fillStyle = '#ff0000';
                    ctx.globalAlpha = 0.3;
                    for (let i = 0; i < 5; i++) {
                        const angle = (i / 5) * Math.PI * 2;
                        ctx.fillRect(Math.cos(angle) * 20 - 5, Math.sin(angle) * 20 - 5, 10, 10);
                    }
                    ctx.globalAlpha = 1;
                } else if (station.active) {
                    // Active station with mode indication
                    let stationColor = '#00ff00';
                    if (station.mode === 'shutdown') stationColor = '#888888';
                    else if (station.mode === 'reduced') stationColor = '#ffaa00';

                    // Glow based on mode
                    if (station.mode === 'running') {
                        ctx.strokeStyle = orbit.color;
                        ctx.lineWidth = 2;
                        ctx.globalAlpha = 0.4 + Math.sin(now * 0.005) * 0.2;
                        ctx.beginPath();
                        ctx.arc(0, 0, 50, 0, Math.PI * 2);
                        ctx.stroke();
                        ctx.globalAlpha = 1;
                    }

                    // Main station body
                    ctx.fillStyle = stationColor;
                    ctx.fillRect(-25, -25, 50, 50);

                    // Panels
                    ctx.fillStyle = '#0088ff';
                    ctx.fillRect(-40, -15, 12, 30);
                    ctx.fillRect(28, -15, 12, 30);

                    // Antenna
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(0, -25);
                    ctx.lineTo(0, -40);
                    ctx.stroke();

                    // Mining beam
                    if (station.mode === 'running' || station.mode === 'reduced') {
                        ctx.strokeStyle = '#ffff00';
                        ctx.lineWidth = 3;
                        ctx.globalAlpha = 0.5 + Math.sin(now * 0.01) * 0.3;
                        ctx.beginPath();
                        ctx.moveTo(0, 25);
                        ctx.lineTo(0, 60);
                        ctx.stroke();
                        ctx.globalAlpha = 1;
                    }

                    // Health bar
                    ctx.fillStyle = '#333333';
                    ctx.fillRect(-25, -35, 50, 6);
                    ctx.fillStyle = station.health > 50 ? '#00ff00' : station.health > 25 ? '#ffaa00' : '#ff0000';
                    ctx.fillRect(-25, -35, 50 * (station.health / 100), 6);
                } else {
                    // Inactive station
                    ctx.strokeStyle = orbit.color;
                    ctx.lineWidth = 2;
                    ctx.setLineDash([5, 5]);
                    ctx.globalAlpha = 0.5 + Math.sin(now * 0.003) * 0.2;
                    ctx.strokeRect(-25, -25, 50, 50);
                    ctx.setLineDash([]);
                    ctx.globalAlpha = 1;

                    ctx.fillStyle = orbit.color;
                    ctx.font = '12px monospace';
                    ctx.textAlign = 'center';
                    ctx.fillText('INACTIVE', 0, 0);
                    ctx.textAlign = 'left';
                }

                ctx.restore();
            });

            // Draw graveyards
            GRAVEYARDS.forEach(grave => {
                const collected = collectedData.some(d => d.name === grave.datapack.name);

                ctx.save();
                ctx.translate(grave.position.x, grave.position.y);

                if (!collected) {
                    // Pulsing glow
                    const glowSize = GRAVEYARD_SIZE + Math.sin(now * 0.003) * 5;
                    ctx.strokeStyle = grave.datapack.color;
                    ctx.lineWidth = 3;
                    ctx.globalAlpha = 0.5;
                    ctx.beginPath();
                    ctx.arc(0, 0, glowSize, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.globalAlpha = 1;

                    // Main structure
                    ctx.fillStyle = grave.datapack.color;
                    ctx.fillRect(-15, -15, 30, 30);

                    // Satellite panels
                    ctx.fillStyle = '#4488ff';
                    ctx.fillRect(-25, -8, 8, 16);
                    ctx.fillRect(17, -8, 8, 16);

                    // Antenna
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(0, -15);
                    ctx.lineTo(0, -25);
                    ctx.stroke();
                } else {
                    // Faded collected version
                    ctx.fillStyle = '#444444';
                    ctx.globalAlpha = 0.3;
                    ctx.fillRect(-15, -15, 30, 30);
                    ctx.globalAlpha = 1;
                }

                ctx.restore();
            });

            // Draw threats
            threats.forEach(threat => {
                ctx.save();
                ctx.translate(threat.x, threat.y);

                if (threat.visualType === 'debris') {
                    ctx.fillStyle = '#888888';
                    for (let i = 0; i < 8; i++) {
                        const angle = (i / 8) * Math.PI * 2 + now * 0.003;
                        const dist = 12 + Math.sin(now * 0.005 + i) * 4;
                        ctx.fillRect(Math.cos(angle) * dist - 2, Math.sin(angle) * dist - 2, 4, 4);
                    }
                } else if (threat.visualType === 'radiation') {
                    ctx.strokeStyle = '#ffaa00';
                    ctx.lineWidth = 2;
                    for (let i = 0; i < 3; i++) {
                        ctx.globalAlpha = 0.7 - i * 0.2;
                        ctx.beginPath();
                        ctx.arc(0, 0, 15 + i * 8 + (now * 0.15) % 8, 0, Math.PI * 2);
                        ctx.stroke();
                    }
                    ctx.globalAlpha = 1;
                } else if (threat.visualType === 'storm') {
                    ctx.fillStyle = '#ff4444';
                    for (let i = 0; i < 12; i++) {
                        const angle = (i / 12) * Math.PI * 2 + now * 0.004;
                        const dist = 15 + Math.sin(now * 0.006 + i) * 8;
                        ctx.globalAlpha = 0.7;
                        ctx.beginPath();
                        ctx.arc(Math.cos(angle) * dist, Math.sin(angle) * dist, 3, 0, Math.PI * 2);
                        ctx.fill();
                    }
                    ctx.globalAlpha = 1;
                }

                ctx.restore();
            });

            // Draw player ship
            ctx.save();
            ctx.translate(player.x, player.y);

            // Shield effect
            if (player.shield) {
                ctx.strokeStyle = '#00ffff';
                ctx.lineWidth = 3;
                ctx.globalAlpha = 0.6 + Math.sin(now * 0.02) * 0.3;
                ctx.beginPath();
                ctx.arc(0, 0, 35, 0, Math.PI * 2);
                ctx.stroke();
                ctx.globalAlpha = 1;
            }

            // Ship body
            ctx.fillStyle = '#00ff00';
            ctx.beginPath();
            ctx.moveTo(15, 0);
            ctx.lineTo(-10, -10);
            ctx.lineTo(-10, 10);
            ctx.closePath();
            ctx.fill();

            // Ship wings
            ctx.fillStyle = '#0088ff';
            ctx.fillRect(-10, -15, 8, 5);
            ctx.fillRect(-10, 10, 8, 5);

            // Thruster
            ctx.fillStyle = '#ffaa00';
            ctx.globalAlpha = 0.8;
            ctx.beginPath();
            ctx.arc(-12, 0, 3 + Math.sin(now * 0.02) * 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;

            ctx.restore();

            animationId = requestAnimationFrame(render);
        };

        render();
        return () => { if (animationId) cancelAnimationFrame(animationId); };
    }, [gamePhase, player, threats, collectedData]);

    // Spawn threats for player
    useEffect(() => {
        if (gamePhase !== 'exploration') return;

        const spawnThreat = () => {
            const threatTypes = [
                {
                    name: 'Debris Field', type: 'debris', visualType: 'debris',
                    speed: 1.5, damage: 10
                },
                {
                    name: 'Solar Radiation', type: 'radiation', visualType: 'radiation',
                    speed: 2, damage: 15
                },
                {
                    name: 'Particle Storm', type: 'thermal', visualType: 'storm',
                    speed: 1.2, damage: 20
                }
            ];

            const threat = threatTypes[Math.floor(Math.random() * threatTypes.length)];
            const edge = Math.floor(Math.random() * 4);
            let x, y;
            if (edge === 0) { x = Math.random() * CANVAS_WIDTH; y = -20; }
            else if (edge === 1) { x = CANVAS_WIDTH + 20; y = Math.random() * CANVAS_HEIGHT; }
            else if (edge === 2) { x = Math.random() * CANVAS_WIDTH; y = CANVAS_HEIGHT + 20; }
            else { x = -20; y = Math.random() * CANVAS_HEIGHT; }

            const newThreat = { ...threat, id: Date.now() + Math.random(), x, y, hit: false };
            setThreats(prev => [...prev, newThreat]);
            addLog(`${threat.name} incoming!`, 'warning');
        };

        const interval = setInterval(spawnThreat, 3000);
        setTimeout(spawnThreat, 1000);

        return () => clearInterval(interval);
    }, [gamePhase]);

    // Spawn anomalies for active mining stations
    useEffect(() => {
        if (gamePhase !== 'exploration') return;

        const activeStations = miningStations.filter(s =>
            s.active && s.unlocked && (s.mode === 'running' || s.mode === 'reduced')
        );

        if (activeStations.length === 0) return;

        console.log('Active stations for anomalies:', activeStations.length);

        const intervals = activeStations.map(station => {
            const spawnAnomaly = () => {
                if (activeAnomaly) {
                    console.log('Anomaly already active, skipping spawn');
                    return; // Only one anomaly at a time
                }

                const anomalyTypes = [
                    {
                        name: 'Thermal Spike',
                        type: 'thermal',
                        severity: 40 + Math.random() * 30,
                        duration: 5,
                        catastrophicEvent: 'THERMAL RUNAWAY',
                        description: 'Temperature rising rapidly'
                    },
                    {
                        name: 'Radiation Burst',
                        type: 'radiation',
                        severity: 35 + Math.random() * 25,
                        duration: 4,
                        catastrophicEvent: 'RADIATION OVERLOAD',
                        description: 'High-energy particles detected'
                    },
                    {
                        name: 'Debris Impact',
                        type: 'debris',
                        severity: 30 + Math.random() * 20,
                        duration: 3,
                        catastrophicEvent: 'STRUCTURAL FAILURE',
                        description: 'Orbital debris on collision course'
                    },
                    {
                        name: 'Power Fluctuation',
                        type: 'power',
                        severity: 25 + Math.random() * 25,
                        duration: 6,
                        catastrophicEvent: 'POWER CORE MELTDOWN',
                        description: 'Unstable power readings'
                    }
                ];

                const anomaly = anomalyTypes[Math.floor(Math.random() * anomalyTypes.length)];
                const hasRelevantData = collectedData.some(d => d.type === anomaly.type);
                const confidence = hasRelevantData ? 85 : 20;

                const newAnomaly = {
                    ...anomaly,
                    stationId: station.id,
                    stationName: station.name,
                    confidence,
                    hasRelevantData
                };

                console.log('Spawning anomaly:', newAnomaly);
                setActiveAnomaly(newAnomaly);
                addLog(`⚠️ ${anomaly.name} at ${station.name}!`, 'critical');
            };

            const freq = ORBITS[station.orbit].threatFreq;
            console.log(`Setting up anomaly spawner for ${station.name} with frequency ${freq}ms`);
            return setInterval(spawnAnomaly, freq);
        });

        return () => {
            console.log('Cleaning up anomaly intervals');
            intervals.forEach(clearInterval);
        };
    }, [gamePhase, miningStations.map(s => s.mode + s.unlocked).join(','), collectedData.length]);

    // Check for game over
    useEffect(() => {
        if (player.health <= 0 && gamePhase === 'exploration') {
            setDeaths(prev => prev + 1);
            addLog(`SHIP DESTROYED (Deaths: ${deaths + 1})`, 'critical');
            setTimeout(() => {
                setPlayer({ x: 100, y: 100, health: 100, shield: false, shieldTime: 0 });
                setThreats([]);
                addLog('Respawning...', 'info');
            }, 2000);
        }
    }, [player.health, gamePhase, deaths]);

    return (
        <div className="w-full h-screen bg-black text-cyan-400 font-mono overflow-hidden">
            <div className="border-b-2 border-cyan-900 p-4 flex justify-between items-center bg-gradient-to-r from-gray-900 to-black">
                <div>
                    <h1 className="text-2xl font-bold text-cyan-300 tracking-wider">ORBITAL MINING OPERATIONS</h1>
                    <p className="text-xs text-gray-500">Explore • Mine • Manage Anomalies</p>
                </div>
                <div className="flex gap-6 text-sm">
                    <div><span className="text-gray-500">CREDITS:</span><span className={`ml-2 font-bold ${credits < 1000 ? 'text-red-500' : 'text-green-400'}`}>{Math.round(credits)}</span></div>
                    <div><span className="text-gray-500">HEALTH:</span><span className={`ml-2 font-bold ${player.health < 30 ? 'text-red-500' : player.health < 60 ? 'text-yellow-400' : 'text-green-400'}`}>{Math.round(player.health)}</span></div>
                    <div><span className="text-gray-500">DATA:</span><span className="ml-2 font-bold text-cyan-400">{collectedData.length}/{GRAVEYARDS.length}</span></div>
                    <div><span className="text-gray-500">DEATHS:</span><span className={`ml-2 font-bold ${deaths === 0 ? 'text-green-400' : deaths < 3 ? 'text-yellow-400' : 'text-red-500'}`}>{deaths}</span></div>
                    {player.shield && <div><span className="text-cyan-400 font-bold flex items-center gap-1"><Shield size={16} />SHIELD {player.shieldTime.toFixed(1)}s</span></div>}
                </div>
            </div>

            <div className="flex h-[calc(100vh-80px)]">
                <div className="flex-1 relative bg-gradient-to-br from-gray-900 via-black to-blue-950 flex items-center justify-center">
                    <div className="relative">
                        <canvas ref={canvasRef} width={CANVAS_WIDTH} height={CANVAS_HEIGHT} className="border-2 border-cyan-900 rounded bg-black" />

                        {nearbyGraveyard && (
                            <div className="absolute top-4 left-1/2 transform -translate-x-1/2 bg-cyan-950/90 border border-cyan-400 p-3 rounded-lg z-10">
                                <div className="text-cyan-300 font-bold text-sm">{nearbyGraveyard.name}</div>
                                <div className="text-gray-400 text-xs">Fly closer to collect data</div>
                            </div>
                        )}

                        {miningStations.filter(s => !s.unlocked && Math.hypot(player.x - s.position.x, player.y - s.position.y) < 80).map(station => {
                            const totalEarned = miningStations.reduce((sum, st) => sum + st.totalRevenue, 0);
                            const canUnlock = totalEarned >= station.unlockRevenue && credits >= station.unlockCost;

                            return (
                                <div key={station.id} className="absolute top-20 left-1/2 transform -translate-x-1/2 bg-purple-950/90 border border-purple-400 p-3 rounded-lg z-10 max-w-xs">
                                    <div className="text-purple-300 font-bold text-sm mb-1">{station.name} 🔒</div>
                                    <div className="text-gray-400 text-xs mb-2">{ORBITS[station.orbit].name}</div>
                                    <div className="text-xs space-y-1 mb-2">
                                        <div className={totalEarned >= station.unlockRevenue ? 'text-green-400' : 'text-gray-400'}>
                                            Revenue: {Math.round(totalEarned)} / {station.unlockRevenue}
                                        </div>
                                        <div className={credits >= station.unlockCost ? 'text-green-400' : 'text-gray-400'}>
                                            Cost: {station.unlockCost} credits
                                        </div>
                                    </div>
                                    {canUnlock ? (
                                        <button
                                            onClick={() => unlockStation(station.id)}
                                            className="bg-purple-900 hover:bg-purple-800 border border-purple-400 px-3 py-2 rounded text-xs text-white font-bold w-full">
                                            UNLOCK STATION
                                        </button>
                                    ) : (
                                        <div className="text-red-400 text-xs text-center">Keep mining to unlock</div>
                                    )}
                                </div>
                            );
                        })}

                        <div className="absolute bottom-4 left-4 bg-gray-900/90 border border-cyan-900 p-3 rounded-lg">
                            <div className="text-xs space-y-1">
                                <div className="text-cyan-400 font-bold mb-2">CONTROLS</div>
                                <div className="text-gray-400">WASD / Arrow Keys: Move</div>
                                <div className="text-gray-400">Space: Activate Shield</div>
                            </div>
                        </div>

                        <div className="absolute bottom-4 right-4 bg-gray-900/90 border border-cyan-900 p-3 rounded-lg max-w-xs">
                            <div className="text-xs space-y-1 max-h-24 overflow-y-auto">
                                {eventLog.map((log, i) => (
                                    <div key={i} className={log.type === 'critical' ? 'text-red-400' : log.type === 'warning' ? 'text-yellow-400' : log.type === 'success' ? 'text-green-400' : 'text-gray-400'}>{log.message}</div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="w-96 bg-gray-900 border-l-2 border-cyan-900 p-6 overflow-y-auto">
                    {activeAnomaly ? (
                        <div className="mb-6 bg-red-950/50 border-2 border-red-500 p-4 rounded-lg animate-pulse">
                            <div className="flex items-center gap-2 mb-3">
                                <AlertTriangle size={24} className="text-red-500" />
                                <h3 className="text-red-400 font-bold">ANOMALY DETECTED</h3>
                            </div>
                            <div className="space-y-2 text-sm mb-4">
                                <div><span className="text-gray-400">Station:</span><span className="ml-2 text-white font-bold">{activeAnomaly.stationName}</span></div>
                                <div><span className="text-gray-400">Anomaly:</span><span className="ml-2 text-white font-bold">{activeAnomaly.name}</span></div>
                                <div className="text-xs text-gray-400">{activeAnomaly.description}</div>
                                <div><span className="text-gray-400">Severity:</span><span className="ml-2 text-red-400 font-bold">{Math.round(activeAnomaly.severity)}%</span></div>
                                <div><span className="text-gray-400">Duration:</span><span className="ml-2 text-yellow-400 font-bold">{activeAnomaly.duration}s</span></div>
                                <div><span className="text-gray-400">Confidence:</span><span className={`ml-2 font-bold ${activeAnomaly.confidence > 80 ? 'text-green-400' : 'text-red-400'}`}>{activeAnomaly.confidence}%</span></div>

                                {activeAnomaly.hasRelevantData ? (
                                    <div className="bg-cyan-950/50 border-l-2 border-cyan-400 p-2 text-xs mt-2">
                                        <div className="text-cyan-400 font-bold mb-1">CAUSAL MODEL AVAILABLE:</div>
                                        <div className="text-cyan-300">Historical data suggests {activeAnomaly.confidence}% confidence in prediction</div>
                                    </div>
                                ) : (
                                    <div className="bg-yellow-950/50 border-l-2 border-yellow-400 p-2 text-xs mt-2 text-yellow-400">
                                        NO HISTORICAL DATA - Unable to assess catastrophic risk accurately!
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2">
                                <button
                                    onClick={() => handleAnomalyDecision('shutdown')}
                                    className="w-full bg-gray-800 hover:bg-gray-700 border border-gray-400 p-3 rounded text-xs text-left">
                                    <div className="font-bold text-white mb-1">SHUTDOWN OPERATIONS</div>
                                    <div className="text-gray-400">Safe but lose -{Math.round(activeAnomaly.duration * ORBITS[miningStations.find(s => s.id === activeAnomaly.stationId).orbit].revenue)} credits</div>
                                </button>
                                <button
                                    onClick={() => handleAnomalyDecision('reduced')}
                                    className="w-full bg-yellow-900 hover:bg-yellow-800 border border-yellow-400 p-3 rounded text-xs text-left">
                                    <div className="font-bold text-white mb-1">REDUCE OPERATIONS</div>
                                    <div className="text-gray-400">Medium risk, -{Math.round(activeAnomaly.duration * ORBITS[miningStations.find(s => s.id === activeAnomaly.stationId).orbit].revenue * 0.5)} credits</div>
                                </button>
                                <button
                                    onClick={() => handleAnomalyDecision('continue')}
                                    className="w-full bg-red-900 hover:bg-red-800 border border-red-400 p-3 rounded text-xs text-left">
                                    <div className="font-bold text-white mb-1">CONTINUE FULL OPERATIONS</div>
                                    <div className="text-gray-400">
                                        {activeAnomaly.hasRelevantData ?
                                            'Low risk with causal data (15%)' :
                                            'HIGH CATASTROPHIC RISK (70%)!'
                                        }
                                    </div>
                                    <div className="text-red-400 text-xs mt-1">⚠️ Risk: {activeAnomaly.catastrophicEvent}</div>
                                </button>
                            </div>
                        </div>
                    ) : null}

                    <h2 className="text-xl mb-4 text-cyan-300">MINING STATIONS</h2>
                    <div className="space-y-3 mb-6">
                        {miningStations.map(station => {
                            const orbit = ORBITS[station.orbit];
                            const totalEarned = miningStations.reduce((sum, st) => sum + st.totalRevenue, 0);

                            return (
                                <div key={station.id} className={`bg-gray-800/50 border p-3 rounded-lg ${
                                    station.unlocked ? 'border-cyan-900' : 'border-gray-700'
                                }`}>
                                    <div className="flex justify-between items-start mb-2">
                                        <div>
                                            <div className="text-sm font-bold text-cyan-300">
                                                {station.name} {!station.unlocked && '🔒'}
                                            </div>
                                            <div className="text-xs text-gray-400">{orbit.name}</div>
                                        </div>
                                        <div className={`text-xs font-bold ${
                                            station.mode === 'locked' ? 'text-gray-600' :
                                            station.mode === 'destroyed' ? 'text-red-500' :
                                            station.mode === 'running' ? 'text-green-400' :
                                            station.mode === 'reduced' ? 'text-yellow-400' :
                                            station.mode === 'shutdown' ? 'text-gray-500' :
                                            'text-gray-400'
                                        }`}>
                                            {station.mode.toUpperCase()}
                                        </div>
                                    </div>
                                    {station.unlocked && station.active ? (
                                        <>
                                            <div className="text-xs space-y-1">
                                                <div className="flex justify-between">
                                                    <span className="text-gray-400">Health:</span>
                                                    <span className={`font-bold ${station.health > 50 ? 'text-green-400' : station.health > 25 ? 'text-yellow-400' : 'text-red-400'}`}>
                                                        {Math.round(station.health)}%
                                                    </span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-gray-400">Revenue/s:</span>
                                                    <span className="text-yellow-400 font-bold">{station.mode === 'running' ? orbit.revenue : station.mode === 'reduced' ? Math.round(orbit.revenue * 0.5) : 0}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-gray-400">Earned:</span>
                                                    <span className="text-green-400 font-bold">{Math.round(station.totalRevenue)}</span>
                                                </div>
                                            </div>
                                        </>
                                    ) : !station.unlocked ? (
                                        <div className="text-xs space-y-1">
                                            <div className="text-gray-500">Unlock Requirements:</div>
                                            <div className={totalEarned >= station.unlockRevenue ? 'text-green-400' : 'text-gray-400'}>
                                                • Total Revenue: {Math.round(totalEarned)} / {station.unlockRevenue}
                                            </div>
                                            <div className={credits >= station.unlockCost ? 'text-green-400' : 'text-gray-400'}>
                                                • Cost: {station.unlockCost} credits
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="text-xs text-gray-500">Inactive</div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    <h2 className="text-xl mb-4 text-cyan-300">HERITAGE DATA</h2>
                    <div className="mb-4 bg-blue-950/50 border border-blue-400 p-3 rounded-lg text-xs">
                        <div className="text-blue-300 font-bold mb-1">CAUSAL LEARNING SYSTEM</div>
                        <div className="text-gray-400">Collect historical data to build causal models that predict catastrophic failures with higher confidence.</div>
                    </div>
                    {collectedData.length === 0 ? (
                        <div className="text-gray-500 text-sm text-center py-8">
                            <Satellite size={48} className="mx-auto mb-3 opacity-50" />
                            <p>No heritage data collected yet.</p>
                            <p className="mt-2 text-xs">Fly to the glowing satellites to collect historical failure data!</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {collectedData.map((data, idx) => {
                                const Icon = data.icon;
                                return (
                                    <div key={idx} className="border-2 rounded-lg p-3" style={{ borderColor: data.color, backgroundColor: `${data.color}15` }}>
                                        <div className="flex items-start gap-3">
                                            <Icon size={20} style={{ color: data.color }} />
                                            <div className="flex-1">
                                                <div className="font-bold text-cyan-100 text-sm mb-1">{data.name}</div>
                                                <div className="text-xs text-gray-400 mb-1">{data.description}</div>
                                                <div className="text-xs">
                                                    <span className="text-gray-500">Protects against: </span>
                                                    <span className="text-cyan-300 font-bold">{data.type}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {collectedData.length === GRAVEYARDS.length && (
                        <div className="mt-6 bg-green-950/50 border-2 border-green-500 p-4 rounded-lg">
                            <div className="flex items-center gap-2 mb-2">
                                <CheckCircle size={24} className="text-green-400" />
                                <h3 className="text-green-400 font-bold">ALL DATA COLLECTED!</h3>
                            </div>
                            <div className="text-sm text-gray-300">Complete causal models available for all anomaly types!</div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}