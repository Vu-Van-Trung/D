const canvas = document.getElementById('fireworksCanvas');
const ctx = canvas.getContext('2d');

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
});

class Particle {
    constructor(x, y, color, velocity) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.velocity = velocity;
        this.alpha = 1;
        this.friction = 0.95;
        this.gravity = 0.04;
        this.decay = Math.random() * 0.015 + 0.005;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 2, 0, Math.PI * 2, false);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.restore();
    }

    update() {
        this.velocity.x *= this.friction;
        this.velocity.y *= this.friction;
        this.velocity.y += this.gravity;
        this.x += this.velocity.x;
        this.y += this.velocity.y;
        this.alpha -= this.decay;
    }
}

class Firework {
    constructor(x, y, color) {
        this.x = x;
        this.y = window.innerHeight;
        this.targetY = y;
        this.color = color;
        this.velocity = { x: (Math.random() - 0.5) * 2, y: - (Math.random() * 4 + 12) }; // Slight x drift
        this.particles = [];
        this.trail = [];
        this.exploded = false;
    }

    draw() {
        if (!this.exploded) {
            ctx.beginPath();
            ctx.arc(this.x, this.y, 3, 0, Math.PI * 2, false);
            ctx.fillStyle = `rgba(255, 255, 255, 1)`;
            ctx.fill();

            // Draw trail
            ctx.beginPath();
            if (this.trail.length > 0) {
                ctx.moveTo(this.trail[0].x, this.trail[0].y);
                for (let point of this.trail) {
                    ctx.lineTo(point.x, point.y);
                }
            }
            ctx.strokeStyle = `rgba(255, 255, 255, 0.3)`;
            ctx.stroke();
        }
        this.particles.forEach(particle => particle.draw());
    }

    update() {
        if (!this.exploded) {
            this.trail.push({ x: this.x, y: this.y });
            if (this.trail.length > 5) this.trail.shift();

            this.y += this.velocity.y;
            this.x += this.velocity.x;
            this.velocity.y += 0.2; // Gravity

            if (this.velocity.y >= -2 || this.y <= this.targetY) {
                this.explode();
            }
        }

        this.particles.forEach((particle, index) => {
            if (particle.alpha > 0) {
                particle.update();
            } else {
                this.particles.splice(index, 1);
            }
        });
    }

    explode() {
        this.exploded = true;
        // Big, beautiful explosion
        const particleCount = 200; // Increased back for fullness
        const hue = Math.random() * 360;
        const colorBase = `hsl(${hue}, 100%, 60%)`;

        for (let i = 0; i < particleCount; i++) {
            // physics for rounder, bigger explosion
            const angle = Math.random() * Math.PI * 2;
            // Higher speed range for bigger radius
            const speed = Math.random() * 15 + 2;
            // Add friction variation for "depth"
            const friction = Math.random() * 0.05 + 0.92;

            const velocity = {
                x: Math.cos(angle) * speed,
                y: Math.sin(angle) * speed
            };

            const particle = new Particle(this.x, this.y, colorBase, velocity);
            particle.friction = friction;
            particle.decay = Math.random() * 0.01 + 0.005; // Last longer
            this.particles.push(particle);
        }

        // Add bright white glitter core
        for (let i = 0; i < 30; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 5;
            const velocity = { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed };
            const p = new Particle(this.x, this.y, "white", velocity);
            p.decay = 0.03; // Fade fast (flash)
            this.particles.push(p);
        }
    }
}

const fireworks = [];

function animate() {
    requestAnimationFrame(animate);
    ctx.fillStyle = 'rgba(15, 12, 41, 0.2)'; // Long trail for background clearing
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (Math.random() < 0.03) { // Slightly reduced frequency
        const x = Math.random() * (canvas.width * 0.9) + (canvas.width * 0.05); // Use full width
        const y = Math.random() * (canvas.height * 0.5) + (canvas.height * 0.1);
        fireworks.push(new Firework(x, y));
    }

    fireworks.forEach((firework, index) => {
        firework.update();
        firework.draw();
        if (firework.exploded && firework.particles.length === 0) {
            fireworks.splice(index, 1);
        }
    });
}


// Audio Controls & Autoplay Logic
const musicBtn = document.getElementById('musicToggle');
const audio = document.getElementById('bgMusic');
const welcomeOverlay = document.getElementById('welcome-overlay');
let isPlaying = false;

function startExperience() {
    // 1. Hide Overlay
    if (welcomeOverlay) {
        welcomeOverlay.classList.add('fade-out');
        setTimeout(() => {
            welcomeOverlay.style.display = 'none';
        }, 800);
    }

    // Start Typing Effect when experience starts
    startTyping();

    // 2. Play Audio
    if (!isPlaying) {
        audio.play().then(() => {
            isPlaying = true;
            updateMusicUI();
        }).catch((e) => {
            console.log("Playback failed:", e);
        });
    }
}

function updateMusicUI() {
    if (isPlaying) {
        musicBtn.innerHTML = '🔊'; // Sound On Icon
        musicBtn.classList.add('playing');
    } else {
        musicBtn.innerHTML = '🔇'; // Mute Icon
        musicBtn.classList.remove('playing');
    }
}

// Typing Effect
function startTyping() {
    const text = "Chúc Mừng Năm Mới";
    const typeElement = document.getElementById("type");
    if (!typeElement) return;

    typeElement.innerHTML = ""; // Clear existing
    let i = 0;
    const typeInterval = setInterval(() => {
        typeElement.innerHTML = text.slice(0, i++);
        if (i > text.length) clearInterval(typeInterval);
    }, 150);
}

// Global "Click Anywhere" to start
// This covers the overlay and any background clicks
document.addEventListener('click', () => {
    startExperience();
}, { once: true }); // Only need to trigger once globally

// Specific Button Handler
musicBtn.addEventListener('click', (e) => {
    e.stopPropagation(); // Stop global listener from firing again if clicked later
    if (isPlaying) {
        audio.pause();
        isPlaying = false;
        updateMusicUI();
    } else {
        audio.play().then(() => {
            isPlaying = true;
            updateMusicUI();
        });
    }
});

// Countdown Timer to Lunar New Year 2026 (Feb 17, 2026)
// Snowfall Effect
function createSnow() {
    const snowContainer = document.createElement('div');
    snowContainer.id = 'snow-container';
    document.body.appendChild(snowContainer);

    const snowCount = 50;

    for (let i = 0; i < snowCount; i++) {
        const snow = document.createElement('div');
        snow.className = 'snow';
        const size = Math.random() * 5 + 2;
        snow.style.width = `${size}px`;
        snow.style.height = `${size}px`;
        snow.style.left = `${Math.random() * 100}vw`;
        snow.style.animationDuration = `${Math.random() * 3 + 2}s`;
        snow.style.animationDelay = `${Math.random() * 2}s`;
        snow.style.opacity = Math.random();
        snowContainer.appendChild(snow);
    }
}

// Falling Petals Effect
function createPetals() {
    const petalContainer = document.createElement('div');
    petalContainer.id = 'petal-container';
    petalContainer.style.position = 'absolute';
    petalContainer.style.top = '0';
    petalContainer.style.left = '0';
    petalContainer.style.width = '100%';
    petalContainer.style.height = '100%';
    petalContainer.style.pointerEvents = 'none';
    petalContainer.style.overflow = 'hidden';
    document.body.appendChild(petalContainer);

    const petalCount = 30;

    for (let i = 0; i < petalCount; i++) {
        const petal = document.createElement('div');
        petal.className = 'falling-petal';
        const size = Math.random() * 10 + 5;
        petal.style.width = `${size}px`;
        petal.style.height = `${size}px`;
        petal.style.left = `${Math.random() * 100}vw`;
        petal.style.animationDuration = `${Math.random() * 5 + 3}s`;
        petal.style.animationDelay = `${Math.random() * 5}s`;

        // Randomize color (Pink or Yellow)
        const isPink = Math.random() > 0.5;
        petal.style.background = isPink ? '#FF80AB' : '#FFD700';

        petalContainer.appendChild(petal);
    }
}

createSnow();
createPetals();

animate();
