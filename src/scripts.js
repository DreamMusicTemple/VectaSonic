/* VectaSonic script library. Each entry is a complete script in the live-code language.
   point(t) scripts draw a shape (generators). warp(p, u) scripts change the layer's own object (modifiers).
   all: true means the script is written to run on all four layers at once and reads `layer` (0-3). */
var ScriptLib = [
  { cat: 'Fades and strobes', items: [
    { name: 'Fade in and out', desc: 'Breathes the layer in and out of view.', code: `slider seconds(0.5, 12, 4);
void frame() { fade = 0.5 - 0.5 * cos(TAU * time / seconds); }
vec3 warp(vec3 p, float u) { return p; }
` },
    { name: 'Fade in, hold, fade out', desc: 'A title-card envelope: rise, hold, fall, then a pause.', code: `slider rise(0.1, 6, 1.5);
slider hold(0, 10, 3);
slider fall(0.1, 6, 1.5);
void frame() {
  float t = mod(time, rise + hold + fall + 1);
  if (t < rise) { fade = t / rise; }
  else if (t < rise + hold) { fade = 1; }
  else if (t < rise + hold + fall) { fade = 1 - (t - rise - hold) / fall; }
  else { fade = 0; }
}
vec3 warp(vec3 p, float u) { return p; }
` },
    { name: 'Strobe', desc: 'Flashes the whole layer on and off.', code: `slider rate(0.5, 12, 5);
slider on(0.05, 0.95, 0.5);
void frame() { fade = fract(time * rate) < on; }
vec3 warp(vec3 p, float u) { return p; }
` },
    { name: 'Beat flash', desc: 'Flashes on every beat of the tempo and decays.', code: `slider decay(1, 12, 5);
void frame() { fade = 0.15 + 0.85 * exp(-decay * fract(beat)); }
vec3 warp(vec3 p, float u) { return p; }
` },
    { name: 'Marching dashes', desc: 'Breaks the outline into dashes that travel along it.', code: `slider dashes(2, 60, 16);
slider speed(-4, 4, 1);
vec3 warp(vec3 p, float u) {
  pen = fract(u * floor(dashes) - time * speed) < 0.5;
  return p;
}
` }
  ] },
  { cat: 'Motion', items: [
    { name: 'Elastic stretch', desc: 'Squash and stretch, like rubber.', code: `slider amount(0, 0.9, 0.45);
slider speed(0.2, 6, 1.5);
vec3 warp(vec3 p, float u) {
  float s = 1 + amount * sin(TAU * time * speed);
  return vec3(p.x * s, p.y / s, p.z);
}
` },
    { name: 'Elastic pop-in', desc: 'Springs in from nothing with an overshoot, again and again.', code: `slider every(1, 10, 3);
slider spring(4, 30, 14);
vec3 warp(vec3 p, float u) {
  float t = mod(time, every);
  float s = 1 - exp(-5 * t) * cos(spring * t);
  return p * s;
}
` },
    { name: 'Snake wriggle', desc: 'A sine wave travels along the object.', code: `slider amount(0, 0.6, 0.2);
slider waves(0.5, 8, 2);
slider speed(-4, 4, 1);
vec3 warp(vec3 p, float u) {
  p.y = p.y + amount * sin(waves * PI * p.x - TAU * speed * time);
  return p;
}
` },
    { name: 'Jelly', desc: 'Wobbles side to side from the base up.', code: `slider amount(0, 0.5, 0.15);
slider waves(0.5, 8, 3);
slider speed(0.2, 8, 3);
vec3 warp(vec3 p, float u) {
  p.x = p.x + amount * (p.y + 1) * 0.5 * sin(waves * p.y + time * speed);
  return p;
}
` },
    { name: 'Breathe', desc: 'Slow zoom in and out.', code: `slider depth(0, 0.6, 0.2);
slider rate(0.05, 2, 0.25);
vec3 warp(vec3 p, float u) { return p * (1 + depth * sin(TAU * time * rate)); }
` },
    { name: 'Heartbeat', desc: 'A double thump on every beat of the tempo.', code: `slider punch(0, 0.6, 0.25);
vec3 warp(vec3 p, float u) {
  float b = fract(beat);
  float k = exp(-14 * b) + 0.6 * exp(-14 * abs(b - 0.28));
  return p * (1 + punch * k);
}
` },
    { name: 'Tumble', desc: 'Rotates freely in 3D.', code: `slider spinX(-2, 2, 0.3);
slider spinY(-2, 2, 0.5);
vec3 warp(vec3 p, float u) { return roty(rotx(p, TAU * spinX * time), TAU * spinY * time); }
` },
    { name: 'Pendulum', desc: 'Swings from a pivot at the top.', code: `slider swing(0, 1.5, 0.6);
slider rate(0.1, 3, 0.6);
vec3 warp(vec3 p, float u) {
  float a = swing * sin(TAU * time * rate);
  vec3 q = rot(vec3(p.x, p.y - 0.9, p.z), a);
  return vec3(q.x, q.y + 0.9, q.z);
}
` },
    { name: 'Flag in the wind', desc: 'Ripples that grow away from the left edge.', code: `slider wind(0, 0.5, 0.18);
slider speed(0.5, 8, 3);
vec3 warp(vec3 p, float u) {
  float k = (p.x + 1) * 0.5;
  p.y = p.y + wind * k * sin(5 * p.x - time * speed);
  p.z = p.z + wind * k * cos(4 * p.x - time * speed * 0.8);
  return p;
}
` }
  ] },
  { cat: 'Text and cinematic', items: [
    { name: 'Sweep reveal', obj: 'Text', desc: 'Wipes the object on from left to right.', code: `slider seconds(0.5, 12, 4);
slider hold(0, 0.8, 0.4);
vec3 warp(vec3 p, float u) {
  float t = fract(time / seconds);
  float edge = -1.1 + 2.3 * clamp(t / (1 - hold), 0, 1);
  pen = p.x < edge;
  return p;
}
` },
    { name: 'Typewriter', obj: 'Text', desc: 'Draws the object stroke by stroke in writing order.', code: `slider seconds(0.5, 12, 5);
slider hold(0, 0.8, 0.3);
vec3 warp(vec3 p, float u) {
  pen = u < fract(time / seconds) / (1 - hold);
  return p;
}
` },
    { name: 'Sweeping title', obj: 'Text', desc: 'Slides in from the right at a slant, settles, then leaves to the left.', code: `slider seconds(1, 12, 5);
slider slant(0, 1.5, 0.7);
vec3 warp(vec3 p, float u) {
  float t = fract(time / seconds);
  float k = 1 - ease(t * 3) + (0 - ease((t - 0.75) * 4));
  p.x = p.x + k * 2.4 + p.y * k * slant;
  return p;
}
` },
    { name: 'Trail blur', obj: 'Text', desc: 'The object sweeps side to side and leaves fading ghosts behind it.', code: `slider speed(0.05, 2, 0.35);
slider lag(0.01, 0.3, 0.07);
slider travel(0, 1.2, 0.6);
void setup() { copies = 6; }
vec3 warp(vec3 p, float u) {
  float x = travel * sin(TAU * speed * (time - copy * lag));
  if (copy > 0.5) { pen = fract(u * 60) < 1 - copy * 0.16; }
  return vec3(p.x * 0.55 + x, p.y * 0.55, p.z);
}
` },
    { name: 'Zoom trail', obj: 'Text', desc: 'Ghost copies rush toward the viewer.', code: `slider speed(0.1, 3, 0.6);
void setup() { copies = 5; }
vec3 warp(vec3 p, float u) {
  float k = fract(time * speed + copy / 5);
  pen = fract(u * 50) < 1 - k * 0.8;
  return p * (0.2 + 1.3 * k * k);
}
` },
    { name: 'Title crawl', obj: 'Text', desc: 'Tilts back and scrolls away into the distance.', code: `slider speed(0.02, 1, 0.2);
slider tilt(0, 80, 62);
vec3 warp(vec3 p, float u) {
  float y = mod(p.y * 3 + time * speed + 1.4, 2.8) - 1.4;
  return rotx(vec3(p.x, y, 0), 0 - tilt * PI / 180);
}
` },
    { name: 'Wave text', obj: 'Text', desc: 'Letters ride a wave and lean with it.', code: `slider height(0, 0.5, 0.15);
slider waves(0.5, 6, 1.5);
slider speed(-4, 4, 1.2);
vec3 warp(vec3 p, float u) {
  float a = waves * PI * p.x - TAU * speed * time;
  p.y = p.y + height * sin(a);
  p.x = p.x + p.y * 0.3 * cos(a) * height;
  return p;
}
` },
    { name: 'Glitch', obj: 'Text', desc: 'Horizontal bands jump sideways at random.', code: `slider amount(0, 1, 0.35);
slider shift(0, 1, 0.4);
slider rate(1, 30, 9);
vec3 warp(vec3 p, float u) {
  float band = floor(p.y * 14);
  float t = floor(time * rate);
  if (hash(band * 13.7 + t * 7.1) < amount) { p.x = p.x + (hash(band + t * 3.3) - 0.5) * shift; }
  return p;
}
` },
    { name: 'Punch in', obj: 'Text', desc: 'Slams in from huge on every bar.', code: `slider bars(1, 8, 2);
vec3 warp(vec3 p, float u) {
  float t = fract(beat / (4 * floor(bars)));
  float s = 1 + 6 * exp(-9 * t);
  fade = clamp(t * 12, 0, 1);
  return p * s;
}
` }
  ] },
  { cat: 'Mirrors and mandalas', items: [
    { name: 'Mirror', desc: 'The object and its mirror image, side by side. Gap can move by itself: speed sets how fast, amount how far, as a percentage.', code: `slider gap(0, 1, 0.5);
slider gap_speed(0, 4, 0);
slider gap_amount(0, 100, 0);
float mv(float v, float sp, float am) { return v * (1 + am * 0.01 * sin(TAU * sp * time)); }
void setup() { copies = 2; }
vec3 warp(vec3 p, float u) {
  float side = copy < 0.5 ? 1 : -1;
  float g = mv(gap, gap_speed, gap_amount);
  return vec3(side * (p.x * 0.5 + g * 0.5), p.y * 0.5, p.z * 0.5);
}
` },
    { name: 'Four-way mirror', desc: 'Mirrored left, right, up and down. Gap has its own speed and amount.', code: `slider gap(0, 1, 0.5);
slider gap_speed(0, 4, 0);
slider gap_amount(0, 100, 0);
float mv(float v, float sp, float am) { return v * (1 + am * 0.01 * sin(TAU * sp * time)); }
void setup() { copies = 4; }
vec3 warp(vec3 p, float u) {
  float sx = mod(copy, 2) < 0.5 ? 1 : -1;
  float sy = copy < 1.5 ? 1 : -1;
  float g = mv(gap, gap_speed, gap_amount);
  return vec3(sx * (p.x * 0.45 + g * 0.5), sy * (p.y * 0.45 + g * 0.5), p.z * 0.45);
}
` },
    { name: 'Kaleidoscope', desc: 'Turns any object into a rotating mandala. Segments, reach and spin each have a speed and an amount: speed sets how fast the control moves by itself, amount how far, as a percentage of its value.', code: `slider segments(2, 16, 6);
slider segments_speed(0, 4, 0);
slider segments_amount(0, 100, 0);
slider reach(0, 0.8, 0.45);
slider reach_speed(0, 4, 0);
slider reach_amount(0, 100, 0);
slider spin(-1, 1, 0.05);
slider spin_speed(0, 4, 0);
slider spin_amount(0, 100, 0);
float mv(float v, float sp, float am) { return v * (1 + am * 0.01 * sin(TAU * sp * time)); }
float n = 6;
float r = 0.45;
float ang = 0;
void frame() {
  n = clamp(floor(mv(segments, segments_speed, segments_amount) + 0.5), 2, 32);
  r = mv(reach, reach_speed, reach_amount);
  ang = ang + TAU * mv(spin, spin_speed, spin_amount) * dt;
  copies = n;
}
vec3 warp(vec3 p, float u) {
  vec3 q = vec3(p.x * 0.4 + r, p.y * 0.4, p.z * 0.4);
  if (mod(copy, 2) > 0.5) { q.y = 0 - q.y; }
  return rot(q, copy * TAU / n + ang);
}
` },
    { name: 'Echo tunnel', desc: 'Copies shrink into the distance and twist. Twist has its own speed and amount.', code: `slider speed(-2, 2, 0.4);
slider twist(-1, 1, 0.15);
slider twist_speed(0, 4, 0);
slider twist_amount(0, 100, 0);
float mv(float v, float sp, float am) { return v * (1 + am * 0.01 * sin(TAU * sp * time)); }
void setup() { copies = 8; }
vec3 warp(vec3 p, float u) {
  float k = copy + fract(time * speed);
  return rot(p * pow(0.72, k), k * mv(twist, twist_speed, twist_amount));
}
` },
    { name: 'Water reflection', desc: 'A rippling reflection below the object. Ripple has its own speed and amount.', code: `slider ripple(0, 0.15, 0.04);
slider ripple_speed(0, 4, 0);
slider ripple_amount(0, 100, 0);
slider speed(0.5, 8, 3);
float mv(float v, float sp, float am) { return v * (1 + am * 0.01 * sin(TAU * sp * time)); }
void setup() { copies = 2; }
vec3 warp(vec3 p, float u) {
  if (copy < 0.5) { return vec3(p.x * 0.6, p.y * 0.5 + 0.45, p.z); }
  float y = 0 - (p.y * 0.5 + 0.45) * 0.8;
  pen = fract(u * 80) < 0.6;
  return vec3(p.x * 0.6 + mv(ripple, ripple_speed, ripple_amount) * sin(y * 40 + time * speed), y, p.z);
}
` },
    { name: 'Mandala maker', desc: 'Builds a mandala from rings of petals. Petals, rings, depth and spin each have a speed and an amount (a percentage of the value).', code: `slider petals(3, 24, 8);
slider petals_speed(0, 4, 0);
slider petals_amount(0, 100, 0);
slider rings(1, 8, 4);
slider rings_speed(0, 4, 0);
slider rings_amount(0, 100, 0);
slider depth(0, 1, 0.55);
slider depth_speed(0, 4, 0);
slider depth_amount(0, 100, 0);
slider spin(-1, 1, 0.04);
slider spin_speed(0, 4, 0);
slider spin_amount(0, 100, 0);
float mv(float v, float sp, float am) { return v * (1 + am * 0.01 * sin(TAU * sp * time)); }
float n = 4;
float pk = 8;
float dp = 0.55;
float ang = 0;
void frame() {
  n = clamp(floor(mv(rings, rings_speed, rings_amount) + 0.5), 1, 16);
  pk = max(1, floor(mv(petals, petals_speed, petals_amount) + 0.5));
  dp = mv(depth, depth_speed, depth_amount);
  ang = ang + TAU * mv(spin, spin_speed, spin_amount) * dt;
  copies = n;
}
vec2 point(float t) {
  float r0 = 0.9 * (copy + 1) / n;
  float k = pk * (mod(copy, 2) < 0.5 ? 1 : 2);
  float r = r0 * (1 - dp * 0.35 * (1 + cos(k * t)));
  float a = t + (mod(copy, 2) < 0.5 ? 1 : -1) * ang + copy * 0.4;
  return vec2(r * cos(a), r * sin(a));
}
` },
    { name: 'Spirograph', desc: 'A wheel rolling inside a ring. Wheel and pen position each have a speed and an amount.', code: `slider wheel(0.1, 0.9, 0.36);
slider wheel_speed(0, 4, 0);
slider wheel_amount(0, 100, 0);
slider pen_at(0.1, 1.5, 0.8);
slider pen_at_speed(0, 4, 0);
slider pen_at_amount(0, 100, 0);
slider turns(1, 25, 9);
float mv(float v, float sp, float am) { return v * (1 + am * 0.01 * sin(TAU * sp * time)); }
vec2 point(float t) {
  float a = t * floor(turns);
  float w = clamp(mv(wheel, wheel_speed, wheel_amount), 0.05, 0.95);
  float pa = mv(pen_at, pen_at_speed, pen_at_amount);
  float k = (1 - w) / w;
  float s = 0.8 / (1 - w + w * abs(pa) + 0.001);
  return vec2(s * ((1 - w) * cos(a) + w * pa * cos(k * a + time * 0.2)),
              s * ((1 - w) * sin(a) - w * pa * sin(k * a + time * 0.2)));
}
` }
  ] },
  { cat: 'Cymatics', items: [
    { name: 'Chladni sand', desc: 'Sand grains gather on the nodal lines of a vibrating plate.', code: `slider n(1, 8, 3);
slider m(1, 8, 5);
slider settle(0, 1, 0.9);
void setup() { dotted = 1; }
float plate(float x, float y) {
  float a = floor(n) * PI;
  float b = floor(m) * PI;
  return cos(a * x) * cos(b * y) - cos(b * x) * cos(a * y);
}
vec2 point(float t) {
  float s = t * 211.7;
  float x = hash(s) * 2 - 1;
  float y = hash(s + 9.1) * 2 - 1;
  for (int i = 0; i < 4; i++) {
    float f = plate(x, y);
    float gx = (plate(x + 0.01, y) - f) * 100;
    float gy = (plate(x, y + 0.01) - f) * 100;
    float g = gx * gx + gy * gy + 0.5;
    x = x - settle * f * gx / g;
    y = y - settle * f * gy / g;
  }
  return vec2(x * 0.9, y * 0.9);
}
` },
    { name: 'Cymatic flower', desc: 'A standing wave around a circle, like water in a bowl.', code: `slider modes(2, 24, 7);
slider drive(0, 0.5, 0.22);
slider rate(0.1, 8, 1.5);
void setup() { copies = 4; }
vec2 point(float t) {
  float r0 = 0.25 + 0.2 * copy;
  float r = r0 + drive * (1 - copy * 0.15) * sin(floor(modes) * t) * sin(TAU * rate * time + copy * 0.8);
  return vec2(r * cos(t), r * sin(t));
}
` },
    { name: 'Resonance figure', desc: 'Two frequencies locked in a ratio, drifting slowly.', code: `slider a(1, 12, 3);
slider b(1, 12, 4);
slider drift(-1, 1, 0.1);
vec2 point(float t) {
  float r = 0.85 * cos(floor(a) * t) * cos(floor(b) * t * 0.5 + time * drift);
  return vec2(r * cos(t), r * sin(t));
}
` },
    { name: 'Ripple tank', desc: 'Rings spreading from the centre across the object.', code: `slider depth(0, 0.3, 0.08);
slider rings(1, 20, 8);
slider speed(-6, 6, 2);
vec3 warp(vec3 p, float u) {
  float r = length(vec2(p.x, p.y)) + 0.0001;
  float d = depth * sin(rings * r * PI - time * speed) / r;
  return vec3(p.x + p.x * d, p.y + p.y * d, p.z);
}
` }
  ] },
  { cat: 'Particles', items: [
    { name: 'Disintegrate and reform', desc: 'The object breaks into dust, drifts, then pulls itself back together.', code: `slider seconds(2, 20, 8);
slider spread(0.1, 2, 0.7);
vec3 warp(vec3 p, float u) {
  float t = fract(time / seconds);
  float a = smoothstep(0.25, 0.5, t) - smoothstep(0.75, 1, t);
  dotted = a > 0.02;
  float s = u * 917.3;
  vec3 d = vec3(hash(s) - 0.5, hash(s + 1.7) - 0.5, hash(s + 3.1) - 0.5);
  return p + d * (a * spread * 2) + vec3(0, 0 - a * a * 0.25, 0);
}
` },
    { name: 'Dust in the wind', desc: 'Blows away from one side to the other, then returns.', code: `slider seconds(2, 20, 7);
slider wind(0.2, 3, 1.2);
vec3 warp(vec3 p, float u) {
  float t = tri(time / seconds);
  float a = clamp(t * 3.2 - (p.x + 1) * 0.8, 0, 1);
  dotted = t > 0.03;
  float s = u * 531.9;
  p.x = p.x + a * a * wind * (0.5 + hash(s));
  p.y = p.y + a * (hash(s + 2.2) - 0.3) * 0.6 * sin(time * 2 + s);
  return p;
}
` },
    { name: 'Vortex', desc: 'Spirals into the centre and back out.', code: `slider seconds(2, 20, 6);
slider turns(0, 6, 2);
vec3 warp(vec3 p, float u) {
  float a = 0.5 - 0.5 * cos(TAU * time / seconds);
  float r = length(vec2(p.x, p.y));
  vec3 q = rot(p, a * turns * TAU * (1 - r * 0.5));
  return q * (1 - a * 0.95);
}
` },
    { name: 'Explode', desc: 'Bursts outward from the centre, then snaps back.', code: `slider seconds(1, 12, 4);
slider force(0.2, 4, 1.5);
vec3 warp(vec3 p, float u) {
  float t = fract(time / seconds);
  float a = t < 0.5 ? 0 : (t - 0.5) * 2;
  dotted = a > 0.01;
  float k = a * force * (0.4 + hash(u * 733.1));
  return vec3(p.x * (1 + k), p.y * (1 + k) - a * a * 0.5, p.z * (1 + k));
}
` },
    { name: 'Starfield', desc: 'Stars streaming toward the viewer.', code: `slider speed(0.05, 3, 0.5);
void setup() { dotted = 1; }
vec2 point(float t) {
  float s = t * 97.3;
  float a = hash(s) * TAU;
  float z = fract(hash(s + 4.2) + time * speed);
  float r = z * z * 1.3;
  return vec2(r * cos(a), r * sin(a));
}
` },
    { name: 'Fireworks', desc: 'A burst that blooms, falls and fires again somewhere new.', code: `slider every(0.5, 6, 2);
slider power(0.2, 1.5, 0.8);
void setup() { dotted = 1; }
vec2 point(float t) {
  float shot = floor(time / every);
  float k = fract(time / every);
  float s = t * 131.9;
  float a = hash(s) * TAU;
  float v = power * (0.3 + 0.7 * hash(s + 5.5));
  float ox = hash(shot * 3.1) - 0.5;
  float oy = hash(shot * 7.7) * 0.5;
  return vec2(ox + v * k * cos(a), oy + v * k * sin(a) - 0.9 * k * k);
}
` },
    { name: 'Snowfall', desc: 'Flakes drifting down with a gentle sway.', code: `slider speed(0.02, 1, 0.15);
slider sway(0, 0.3, 0.08);
void setup() { dotted = 1; }
vec2 point(float t) {
  float s = t * 173.3;
  float y = 1 - 2 * fract(hash(s) + time * speed * (0.5 + hash(s + 3.3)));
  return vec2(hash(s + 6.6) * 2 - 1 + sway * sin(time + s), y);
}
` },
    { name: 'Galaxy', desc: 'Spiral arms of stars, slowly turning.', code: `slider arms(1, 6, 3);
slider spin(-1, 1, 0.08);
void setup() { dotted = 1; }
vec2 point(float t) {
  float s = t * 157.1;
  float r = pow(hash(s), 0.7) * 0.95;
  float arm = floor(hash(s + 2.2) * floor(arms)) * TAU / floor(arms);
  float a = arm + r * 5 + (hash(s + 8.8) - 0.5) * 0.7 + TAU * spin * time;
  return vec2(r * cos(a), r * sin(a) * 0.6);
}
` }
  ] },
  { cat: 'Physics and linkage', items: [
    { name: 'Bouncing ball', desc: 'A ball under gravity that squashes when it lands.', code: `slider gravity(1, 20, 9);
slider bounce(0.3, 1, 0.85);
slider size(0.05, 0.4, 0.15);
float bx = -0.6;
float by = 0.6;
float vx = 0.7;
float vy = 0;
float squash = 0;
void setup() { copies = 2; }
void frame() {
  vy = vy - gravity * dt;
  bx = bx + vx * dt;
  by = by + vy * dt;
  if (by < size - 0.8) { by = size - 0.8; vy = abs(vy) * bounce; squash = 1; if (vy < 0.8) { vy = 3.5; } }
  if (bx > 1 - size) { bx = 1 - size; vx = 0 - abs(vx); }
  if (bx < size - 1) { bx = size - 1; vx = abs(vx); }
  squash = squash * 0.8;
}
vec2 point(float t) {
  if (copy > 0.5) { return vec2(cos(t), -0.8); }
  return vec2(bx + size * (1 + squash * 0.5) * cos(t), by + size * (1 - squash * 0.5) * sin(t));
}
` },
    { name: 'Kinematic arm', desc: 'Four linked segments, each joint driven by the one before.', code: `slider reach(0.1, 0.5, 0.3);
slider speed(0.1, 3, 0.7);
slider curl(0, 2, 0.9);
vec2 point(float t) {
  float s = t / PI;
  if (s > 1) { s = 2 - s; }
  vec2 p = vec2(0, -0.6);
  float a = PI / 2;
  for (int i = 0; i < 4; i++) {
    a = a + curl * sin(time * speed * (1 + i * 0.37) + i);
    p = p + vec2(cos(a), sin(a)) * (reach * clamp(s * 4 - i, 0, 1));
  }
  return p;
}
` },
    { name: 'Linked chain', all: true, desc: 'All four layers: each layer is one link, attached to the end of the link before it.', code: `slider reach(0.1, 0.5, 0.32);
slider speed(0.1, 3, 0.6);
slider curl(0, 2, 0.8);
void setup() { copies = 2; }
vec2 point(float t) {
  vec2 p = vec2(0, -0.7);
  float a = PI / 2;
  for (int i = 0; i < layer; i++) {
    a = a + curl * sin(time * speed * (1 + i * 0.37) + i);
    p = p + vec2(cos(a), sin(a)) * reach;
  }
  if (copy > 0.5) { return p + vec2(cos(t), sin(t)) * 0.04; }
  a = a + curl * sin(time * speed * (1 + layer * 0.37) + layer);
  float s = t / PI;
  if (s > 1) { s = 2 - s; }
  return p + vec2(cos(a), sin(a)) * (reach * s);
}
` },
    { name: 'Planetary orbits', all: true, desc: 'All four layers: layer 1 is the sun, layers 2 to 4 are planets on their orbits.', code: `slider speed(0.05, 3, 0.5);
void setup() { copies = 2; }
vec2 point(float t) {
  if (layer < 0.5) {
    float r = 0.12 + (copy > 0.5 ? 0.04 * (1 + cos(12 * t)) : 0);
    return vec2(r * cos(t), r * sin(t));
  }
  float R = 0.2 + 0.24 * layer;
  if (copy < 0.5) { pen = fract(t * 24 / TAU) < 0.5; return vec2(R * cos(t), R * sin(t)); }
  float a = TAU * speed * time / pow(R * 3, 1.5);
  float s = 0.03 + 0.012 * layer;
  return vec2(R * cos(a) + s * cos(t), R * sin(a) + s * sin(t));
}
` },
    { name: 'Running man', desc: 'A stick figure running on the spot: every limb is two linked segments.', code: `slider pace(0.3, 4, 1.6);
slider stride(0.2, 1.2, 0.8);
void setup() { copies = 7; }
vec2 limb(vec2 o, float a1, float a2, float l1, float l2, float s) {
  vec2 j = o + vec2(sin(a1), 0 - cos(a1)) * l1;
  if (s < 0.5) { return o + (j - o) * (s * 2); }
  return j + vec2(sin(a1 + a2), 0 - cos(a1 + a2)) * (l2 * (s * 2 - 1));
}
vec2 point(float t) {
  float s = t / PI;
  if (s > 1) { s = 2 - s; }
  float ph = TAU * pace * time;
  vec2 hip = vec2(-0.03, -0.08 + 0.03 * sin(2 * ph));
  vec2 neck = hip + vec2(0.08, 0.45);
  if (copy < 0.5) { return neck + vec2(0.03, 0.13) + vec2(cos(t), sin(t)) * 0.09; }
  if (copy < 1.5) { return hip + (neck - hip) * s; }
  if (copy < 2.5) { return limb(hip, stride * sin(ph), 0 - 0.2 - 0.9 * (0.5 + 0.5 * sin(ph + 1.6)), 0.27, 0.29, s); }
  if (copy < 3.5) { return limb(hip, stride * sin(ph + PI), 0 - 0.2 - 0.9 * (0.5 + 0.5 * sin(ph + PI + 1.6)), 0.27, 0.29, s); }
  if (copy < 4.5) { return limb(neck, 0 - stride * 0.8 * sin(ph), 0.9 + 0.4 * sin(ph), 0.2, 0.2, s); }
  if (copy < 5.5) { return limb(neck, 0 - stride * 0.8 * sin(ph + PI), 0.9 + 0.4 * sin(ph + PI), 0.2, 0.2, s); }
  pen = fract(t * 3 / TAU + time * pace * 0.8) < 0.5;
  return vec2(0 - cos(t), -0.66);
}
` },
    { name: 'Pendulum wave', desc: 'Nine pendulums of different lengths drift in and out of step.', code: `slider swing(0.1, 1, 0.5);
slider speed(0.2, 3, 1);
void setup() { copies = 9; }
vec2 point(float t) {
  float s = t / PI;
  if (s > 1) { s = 2 - s; }
  float len = 0.55 + copy * 0.1;
  float a = swing * cos(TAU * speed * time / sqrt(len));
  vec2 top = vec2(-0.6 + copy * 0.15, 0.85);
  vec2 bob = top + vec2(sin(a), 0 - cos(a)) * len;
  if (s > 0.85) { return bob + vec2(cos(t * 8), sin(t * 8)) * 0.035; }
  return top + (bob - top) * (s / 0.85);
}
` },
    { name: 'Mass on a spring', desc: 'Hooke\'s law with damping: the mass rings down, then gets a fresh kick.', code: `slider stiffness(1, 40, 14);
slider damping(0, 2, 0.35);
slider mass(0.3, 3, 1);
float y = 0.5;
float v = 0;
void setup() { copies = 2; }
void frame() {
  float a = (0 - stiffness * y - damping * v) / mass;
  v = v + a * dt;
  y = y + v * dt;
  if (abs(y) < 0.01 && abs(v) < 0.03) { v = 2.2; }
}
vec2 point(float t) {
  float bottom = 0.1 - y * 0.5;
  if (copy > 0.5) { return vec2(0.14 * clamp(1.6 * cos(t), -1, 1), bottom - 0.13 + 0.12 * clamp(1.6 * sin(t), -1, 1)); }
  float s = t / TAU;
  return vec2(0.12 * sin(s * 12 * TAU), 0.9 + (bottom - 0.9) * s);
}
` },
    { name: 'Projectile', desc: 'A launch angle and power draw the arc; a ball flies along it.', code: `slider angle(15, 80, 55);
slider power(0.5, 2.5, 1.7);
slider gravity(1, 6, 3);
void setup() { copies = 3; }
vec2 point(float t) {
  float a = angle * PI / 180;
  float vx = power * cos(a);
  float vy = power * sin(a);
  float T = 2 * vy / gravity;
  float k = min(1.7 / max(vx * T, 0.01), 1.4 / max(vy * vy / (2 * gravity), 0.01));
  if (copy < 0.5) {
    float tt = t / TAU * T;
    pen = fract(t * 20 / TAU) < 0.5;
    return vec2(-0.85 + vx * tt * k, -0.7 + (vy * tt - 0.5 * gravity * tt * tt) * k);
  }
  if (copy < 1.5) {
    float tb = min(mod(time, T + 0.6), T);
    return vec2(-0.85 + vx * tb * k + 0.04 * cos(t), -0.7 + (vy * tb - 0.5 * gravity * tb * tb) * k + 0.04 * sin(t));
  }
  return vec2(cos(t) * 0.95, -0.7);
}
` },
    { name: 'Sine snake', desc: 'A snake that swims across the screen.', code: `slider waves(0.5, 6, 2);
slider height(0, 0.5, 0.2);
slider speed(-4, 4, 1.2);
void setup() { copies = 2; }
vec2 point(float t) {
  float hx = 0.8;
  float hy = height * sin(waves * PI * hx - TAU * speed * time);
  if (copy > 0.5) { return vec2(hx + 0.07 * cos(t), hy + 0.05 * sin(t)); }
  float s = t / PI;
  if (s > 1) { s = 2 - s; }
  float x = -0.9 + 1.7 * s;
  return vec2(x, height * s * sin(waves * PI * x - TAU * speed * time));
}
` },
    { name: 'Orbiting moons', all: true, desc: 'All four layers: each layer\'s object circles the centre at its own distance and speed.', code: `slider speed(0.05, 2, 0.3);
slider size(0.1, 1, 0.3);
vec3 warp(vec3 p, float u) {
  float R = 0.22 * layer;
  float a = TAU * speed * time * (1.6 - layer * 0.35) + layer * 1.3;
  return vec3(p.x * size + R * cos(a), p.y * size + R * sin(a), p.z * size);
}
` }
  ] },
  { cat: 'Sidechain', items: [
    { name: 'Sidechain duck', desc: 'Fades this layer down whenever the source layer plays a note. Set source to the layer that should push this one out of the way.', code: `slider source(1, 4, 1);
slider amount(0, 1, 0.9);
void frame() { fade = 1 - amount * level(source); }
vec3 warp(vec3 p, float u) { return p; }
` },
    { name: 'Sidechain pump', desc: 'Shrinks this layer on every note of the source layer, then lets it swell back.', code: `slider source(1, 4, 1);
slider amount(0, 1, 0.7);
vec3 warp(vec3 p, float u) { return p * (1 - amount * level(source)); }
` },
    { name: 'Sidechain swell', desc: 'The opposite of a duck: this layer grows with the source layer.', code: `slider source(1, 4, 1);
slider amount(0, 1.5, 0.6);
vec3 warp(vec3 p, float u) { return p * (1 + amount * level(source)); }
` },
    { name: 'Sidechain gate', desc: 'This layer shows only while the source layer is playing.', code: `slider source(1, 4, 1);
slider threshold(0.02, 0.9, 0.1);
void frame() { fade = level(source) > threshold; }
vec3 warp(vec3 p, float u) { return p; }
` },
    { name: 'Sidechain shake', desc: 'The source layer rattles this one: the louder the source, the harder the shake.', code: `slider source(1, 4, 1);
slider amount(0, 0.5, 0.15);
vec3 warp(vec3 p, float u) {
  float k = amount * level(source);
  return p + vec3(k * (noise(u * 40 + time * 30) - 0.5), k * (noise(u * 40 + 9 + time * 30) - 0.5), 0);
}
` },
    { name: 'Sidechain twist', desc: 'The source layer turns this one: each note kicks it round and it settles back.', code: `slider source(1, 4, 1);
slider turn(-1, 1, 0.25);
vec3 warp(vec3 p, float u) { return rot(p, turn * TAU * level(source)); }
` }
  ] },
  { cat: 'Crop circles', items: [
    { name: 'Galaxy of circles', desc: 'Spiral arms made of circles that swell and shrink along each arm, turning slowly. Up to 32 circles.', code: `slider arms(2, 8, 6);
slider per_arm(2, 5, 5);
slider curl(0, 1.2, 0.5);
slider curl_speed(0, 4, 0);
slider curl_amount(0, 100, 0);
slider spin(-1, 1, 0.05);
float mv(float v, float sp, float am) { return v * (1 + am * 0.01 * sin(TAU * sp * time)); }
float na = 6;
float np = 5;
float ang = 0;
void frame() {
  na = floor(arms + 0.5);
  np = min(floor(per_arm + 0.5), floor(32 / na));
  ang = ang + TAU * spin * dt;
  copies = na * np;
}
vec2 point(float t) {
  float arm = mod(copy, na);
  float k = floor(copy / na);
  float f = (k + 0.5) / np;
  float a = arm * TAU / na + f * TAU * mv(curl, curl_speed, curl_amount) + ang;
  float R = 0.1 + 0.85 * f;
  float r = 0.025 + 0.065 * sin(PI * f);
  return vec2(R * cos(a) + r * cos(t), R * sin(a) + r * sin(t));
}
` },
    { name: 'Double spiral', desc: 'Two spirals joined in an S, winding and unwinding.', code: `slider turns(1, 6, 3);
slider turns_speed(0, 4, 0);
slider turns_amount(0, 100, 0);
slider spin(-1, 1, 0);
float mv(float v, float sp, float am) { return v * (1 + am * 0.01 * sin(TAU * sp * time)); }
float ang = 0;
void frame() { ang = ang + TAU * spin * dt; }
vec2 point(float t) {
  float u = t / TAU;
  float side = u < 0.5 ? 1 : -1;
  float v = u < 0.5 ? 1 - 2 * u : 2 * u - 1;
  float n = mv(turns, turns_speed, turns_amount);
  float a = (v - 1) * n * TAU - PI / 2;
  float r = 0.46 * v;
  pen = u > 0.004;
  vec2 p = vec2(side * r * cos(a), side * (0.46 + r * sin(a)));
  return rot(p, ang);
}
` },
    { name: 'Vortex eye', desc: 'Nested shapes inside a circle, each turned a little more than the last, like a camera iris.', code: `slider sides(3, 8, 3);
slider layers(2, 14, 7);
slider shrink(0.5, 0.95, 0.74);
slider twist(-1, 1, 0.42);
slider twist_speed(0, 4, 0);
slider twist_amount(0, 100, 0);
slider spin(-1, 1, 0.03);
float mv(float v, float sp, float am) { return v * (1 + am * 0.01 * sin(TAU * sp * time)); }
float ang = 0;
void frame() { copies = floor(layers) + 1; ang = ang + TAU * spin * dt; }
vec2 point(float t) {
  if (copy < 0.5) { return vec2(cos(t), sin(t)); }
  float n = floor(sides + 0.5);
  float k = t / TAU * n;
  float i = floor(k);
  float f = k - i;
  float r = 0.88 * pow(shrink, copy - 1) * (1 + 0.14 * sin(PI * f));
  float a0 = i * TAU / n + (copy - 1) * mv(twist, twist_speed, twist_amount) + ang;
  float a1 = a0 + TAU / n;
  return vec2(r * mix(cos(a0), cos(a1), f), r * mix(sin(a0), sin(a1), f));
}
` },
    { name: 'Hexagon swirl', desc: 'A ring, a polygon inside it, and spiral arms that sweep from the centre to each corner.', code: `slider arms(3, 10, 6);
slider curl(-4, 4, 2.6);
slider curl_speed(0, 4, 0);
slider curl_amount(0, 100, 0);
slider spin(-1, 1, 0.03);
float mv(float v, float sp, float am) { return v * (1 + am * 0.01 * sin(TAU * sp * time)); }
float n = 6;
float ang = 0;
void frame() { n = floor(arms + 0.5); copies = n + 2; ang = ang + TAU * spin * dt; }
vec2 point(float t) {
  float u = t / TAU;
  if (copy < 0.5) { return vec2(cos(t), sin(t)); }
  if (copy < 1.5) {
    float k = u * n;
    float i = floor(k);
    float f = k - i;
    return vec2(0.9 * mix(cos(i * TAU / n + ang), cos((i + 1) * TAU / n + ang), f), 0.9 * mix(sin(i * TAU / n + ang), sin((i + 1) * TAU / n + ang), f));
  }
  float v = tri(u);
  float a = (copy - 2) * TAU / n - mv(curl, curl_speed, curl_amount) * (1 - v) + ang;
  return vec2(0.9 * v * cos(a), 0.9 * v * sin(a));
}
` },
    { name: 'Nautilus', desc: 'A growing shell spiral with a chambered zigzag inside it.', code: `slider turns(1, 3, 2.1);
slider growth(0.1, 0.3, 0.2);
slider chambers(8, 60, 36);
slider teeth(0, 0.3, 0.14);
slider teeth_speed(0, 4, 0);
slider teeth_amount(0, 100, 0);
slider spin(-1, 1, 0.02);
float mv(float v, float sp, float am) { return v * (1 + am * 0.01 * sin(TAU * sp * time)); }
float ang = 0;
void setup() { copies = 2; }
void frame() { ang = ang + TAU * spin * dt; }
vec2 point(float t) {
  float u = tri(t / TAU);
  float th = u * turns * TAU;
  float r = 0.95 * exp(growth * (th - turns * TAU));
  if (copy > 0.5) { r = r * (0.7 - mv(teeth, teeth_speed, teeth_amount) * tri(u * chambers)); }
  return vec2(r * cos(th + ang), r * sin(th + ang));
}
` },
    { name: 'Node flower', desc: 'A ringed centre with stems out to large circles and curved arms out to small ones.', code: `slider nodes(2, 8, 4);
slider big(0.05, 0.25, 0.17);
slider small(0.03, 0.15, 0.09);
slider spread(0.2, 1, 0.62);
slider spread_speed(0, 4, 0);
slider spread_amount(0, 100, 0);
slider spin(-1, 1, 0.02);
float mv(float v, float sp, float am) { return v * (1 + am * 0.01 * sin(TAU * sp * time)); }
float n = 4;
float ang = 0;
void frame() { n = floor(nodes + 0.5); copies = 2 + n * 3; ang = ang + TAU * spin * dt; }
vec2 point(float t) {
  if (copy < 0.5) { return vec2(0.17 * cos(t), 0.17 * sin(t)); }
  if (copy < 1.5) { return vec2(0.4 * cos(t), 0.4 * sin(t)); }
  float j = copy - 2;
  float k = floor(j / 3);
  float kind = j - k * 3;
  float d = (k + 0.5) * TAU / n + ang;
  float u = t / TAU;
  if (kind < 0.5) {
    if (u < 0.2) { return vec2(cos(d), sin(d)) * mix(0.4, 0.78 - big, u / 0.2); }
    float a = d + PI + (u - 0.2) / 0.8 * TAU;
    return vec2(0.78 * cos(d) + big * cos(a), 0.78 * sin(d) + big * sin(a));
  }
  float sd = kind < 1.5 ? 1 : -1;
  float e = d + sd * mv(spread, spread_speed, spread_amount);
  if (u < 0.3) {
    float f = u / 0.3;
    float m = d + sd * 0.5 * (e - d) / max(0.01, abs(e - d));
    vec2 p0 = vec2(0.4 * cos(d), 0.4 * sin(d));
    vec2 p1 = vec2(0.5 * cos(d + (e - d) * 0.8), 0.5 * sin(d + (e - d) * 0.8));
    vec2 p2 = vec2((0.84 - small) * cos(e), (0.84 - small) * sin(e));
    return p0 * ((1 - f) * (1 - f)) + p1 * (2 * f * (1 - f)) + p2 * (f * f);
  }
  float b = e + PI + (u - 0.3) / 0.7 * TAU;
  return vec2(0.84 * cos(e) + small * cos(b), 0.84 * sin(e) + small * sin(b));
}
` }
  ] },
  { cat: 'Masks and interference', items: [
    { name: 'Scanner reveal', desc: 'A band of lines sweeps the screen and is dented by a hidden shape. Each line is pressed onto the face of the shape it meets first, so the front face shows as the lines arrive and the back face is the last thing seen as they leave. Turns from across to up-and-down on each pass.', code: `slider radius(0.1, 0.8, 0.4);
slider lines(1, 16, 9);
slider gap(0.005, 0.08, 0.022);
slider speed(0.05, 2, 0.3);
slider shape(0, 2, 0);
slider direction(0, 2, 2);
slider hide_x(-0.8, 0.8, 0);
slider hide_y(-0.8, 0.8, 0);
float pos = 0;
float vert = 0;
float back = 0;
void frame() {
  copies = floor(lines);
  float ph = time * speed;
  float pass = floor(ph);
  float f = ph - pass;
  back = mod(pass, 2);
  pos = (back > 0.5 ? 1 - f : f) * 2.6 - 1.3;
  vert = direction < 0.67 ? 0 : (direction < 1.34 ? 1 : mod(floor(pass / 2), 2));
}
float edge(float d) {
  float a = abs(d);
  if (a >= radius) { return 0 - 1; }
  if (shape < 0.67) { return sqrt(radius * radius - d * d); }
  if (shape < 1.34) { return radius; }
  return radius - a;
}
vec2 point(float t) {
  float x = tri(t / TAU) * 2 - 1;
  float dir = back > 0.5 ? 1 : -1;
  float y = pos + dir * copy * gap;
  float cx = vert > 0.5 ? hide_y : hide_x;
  float cy = vert > 0.5 ? hide_x : hide_y;
  float e = edge(x - cx);
  if (e > 0 && abs(y - cy) < e) { y = y < cy ? cy - e : cy + e; }
  pen = abs(y) < 1.02;
  return vert > 0.5 ? vec2(y, x) : vec2(x, y);
}
` },
    { name: 'Force field', desc: 'A hidden shape travels through the object. Lines it meets are pressed onto the face they touch first: the front face dents them as it arrives, and the back face is the last to let go. Works best on lines and gratings. Set travel to 0 to steer it by hand with across and up.', code: `slider radius(0.05, 0.8, 0.35);
slider travel(-2, 2, 0.25);
slider angle(0, 360, 90);
slider across(-1, 1, 0);
slider up(-1, 1, 0);
slider shape(0, 2, 0);
slider soft(0, 1, 0);
slider sync(0, 1, 0);      // 1: locked to the tempo, travel = passes per bar
float cx = 0;
float cy = 0;
float dx = 0;
float dy = 1;
void frame() {
  float a = angle * PI / 180;
  dx = cos(a);
  dy = sin(a);
  float run = sync > 0.5 ? beat / 4 * abs(travel) : time * abs(travel) * 0.5;
  float s = (fract(run) * 2 - 1) * (1.2 + radius) * (travel < 0 ? -1 : 1);
  cx = across + dx * s;
  cy = up + dy * s;
}
vec3 warp(vec3 p, float u) {
  float rx = p.x - cx;
  float ry = p.y - cy;
  /* along = distance along the direction of travel, side = distance across it */
  float along = rx * dx + ry * dy;
  float side = ry * dx - rx * dy;
  float e = 0 - 1;
  if (abs(side) < radius) {
    if (shape < 0.67) { e = sqrt(radius * radius - side * side); }
    else if (shape < 1.34) { e = radius; }
    else { e = radius - abs(side); }
  }
  if (e > 0 && abs(along) < e) {
    /* press the point onto the nearer face: the leading face first, the trailing face last */
    float to = along < 0 ? 0 - e : e;
    float k = mix(1, 0.35 + 0.65 * abs(along) / e, soft);
    float na = mix(to, along, 1 - k);
    p.x = cx + na * dx - side * dy;
    p.y = cy + na * dy + side * dx;
  }
  return p;
}
` },
    { name: 'Mask window', desc: 'Shows the object only inside a moving round window. Turn invert up to cut a hole instead.', code: `slider radius(0.05, 1, 0.4);
slider orbit(0, 1, 0.4);
slider speed(-2, 2, 0.3);
slider invert(0, 1, 0);
vec3 warp(vec3 p, float u) {
  float a = TAU * speed * time;
  float dx = p.x - orbit * cos(a);
  float dy = p.y - orbit * sin(a);
  float inside = dx * dx + dy * dy < radius * radius;
  pen = invert > 0.5 ? 1 - inside : inside;
  return p;
}
` },
    { name: 'Mask blinds', desc: 'Hides the object behind moving slats, like a blind.', code: `slider slats(1, 24, 8);
slider open(0.05, 0.95, 0.5);
slider angle(0, 180, 0);
slider speed(-3, 3, 0.4);
vec3 warp(vec3 p, float u) {
  float a = angle * PI / 180;
  float d = p.x * sin(a) + p.y * cos(a);
  pen = fract(d * slats * 0.5 + time * speed) < open;
  return p;
}
` },
    { name: 'Interference mask', desc: 'Two sets of ripples cross and the object shows only where they add up.', code: `slider waves(2, 40, 14);
slider apart(0, 1, 0.5);
slider speed(-3, 3, 0.5);
slider cut(-1, 1, 0);
vec3 warp(vec3 p, float u) {
  float d1 = length(vec2(p.x - apart * 0.5, p.y));
  float d2 = length(vec2(p.x + apart * 0.5, p.y));
  float v = sin(waves * d1 - TAU * speed * time) + sin(waves * d2 - TAU * speed * time);
  pen = v > cut * 2;
  return p;
}
` },
    { name: 'Interference ripple', desc: 'Two ripple sources push the object about; where the ripples meet they double or cancel.', code: `slider depth(0, 0.2, 0.06);
slider waves(2, 40, 12);
slider apart(0, 1.5, 0.7);
slider speed(-3, 3, 0.6);
vec3 warp(vec3 p, float u) {
  float d1 = length(vec2(p.x - apart * 0.5, p.y)) + 0.001;
  float d2 = length(vec2(p.x + apart * 0.5, p.y)) + 0.001;
  float w1 = sin(waves * d1 - TAU * speed * time);
  float w2 = sin(waves * d2 - TAU * speed * time);
  p.x = p.x + depth * (w1 * (p.x - apart * 0.5) / d1 + w2 * (p.x + apart * 0.5) / d2);
  p.y = p.y + depth * (w1 + w2) * p.y / (d1 + d2) * 2;
  return p;
}
` },
    { name: 'Moire lines', desc: 'Two sets of parallel lines turn against each other and make moving interference bands.', code: `slider lines(4, 40, 22);
slider angle(0, 45, 6);
slider spin(-0.5, 0.5, 0.03);
slider detune(0, 0.3, 0.05);
float ang = 0;
void setup() { copies = 2; }
void frame() { ang = ang + TAU * spin * dt; }
vec2 point(float t) {
  float n = floor(lines) * (copy > 0.5 ? 1 + detune : 1);
  float k = t / TAU * n;
  float i = floor(k);
  float f = k - i;
  float x = (mod(i, 2) < 0.5 ? f : 1 - f) * 1.8 - 0.9;
  float y = (i + 0.5) / n * 1.8 - 0.9;
  return rot(vec2(x, y), copy > 0.5 ? angle * PI / 180 + ang : 0);
}
` },
    { name: 'Moire rings', desc: 'Two sets of rings slide across each other.', code: `slider rings(3, 30, 16);
slider apart(0, 0.6, 0.2);
slider speed(-2, 2, 0.2);
void setup() { copies = 2; }
vec2 point(float t) {
  float n = floor(rings);
  float k = t / TAU * n;
  float i = floor(k);
  float r = 0.85 * (i + 1) / n;
  float a = (k - i) * TAU;
  float side = copy > 0.5 ? 1 : -1;
  pen = k - i > 0.02;
  return vec2(r * cos(a) + side * apart * cos(TAU * speed * time), r * sin(a) + side * apart * 0.4 * sin(TAU * speed * time * 0.7));
}
` }
  ] },
  { cat: 'Springs and spheres', items: [
    { name: 'Spiral ball', desc: 'A ball wound from one spiral, pole to pole. Pull stretches it into a coil spring; spring makes it bounce open and shut by itself; split pulls the two halves apart; weave adds a second spiral wound the other way.', code: `slider turns(2, 40, 12);
slider pull(0, 1, 0);
slider spring(0, 1, 0.5);
slider spring_speed(0.05, 4, 0.4);
slider split(0, 1, 0);
slider weave(0, 1, 0);
slider tilt(-1.6, 1.6, 0.5);
slider spin(-1, 1, 0.1);
float k = 0;
float ang = 0;
void frame() {
  k = clamp(pull + spring * (0.5 - 0.5 * cos(TAU * spring_speed * time)), 0, 1);
  ang = ang + TAU * spin * dt;
  copies = weave > 0.5 ? 2 : 1;
}
vec3 point(float t) {
  float s = tri(t / TAU);
  float z = 0 - cos(PI * s);
  float rad = mix(0.62 * sin(PI * s), 0.3, k);
  float a = turns * TAU * s * (copy > 0.5 ? -1 : 1);
  float y = z * mix(0.62, 0.95, k) + (z > 0 ? 1 : -1) * split * 0.3;
  pen = split < 0.02 || abs(z) > 0.03;
  return roty(rotx(vec3(rad * cos(a), y, rad * sin(a)), tilt), ang) * (1 - split * 0.25);
}
` },
    { name: 'Plasma sphere', desc: 'A spiral sphere with waves running pole to pole, a twist, spikes and a breathing size.', code: `slider turns(4, 40, 16);
slider ripple(0, 0.5, 0.15);
slider ripples(1, 12, 4);
slider flow(-3, 3, 0.5);
slider twist(0, 3, 0.6);
slider spikes(0, 0.5, 0);
slider spike_count(2, 16, 6);
slider breathe(0, 0.5, 0.1);
slider tilt(-1.6, 1.6, 0.4);
slider spin(-1, 1, 0.08);
float ang = 0;
void frame() { ang = ang + TAU * spin * dt; }
vec3 point(float t) {
  float s = tri(t / TAU);
  float z = 0 - cos(PI * s);
  float a = turns * TAU * s + twist * z * sin(time * 0.7);
  float r = 0.62 * (1 + breathe * sin(time * 1.3)) * (1 + ripple * sin(ripples * PI * s - TAU * flow * time) + spikes * cos(spike_count * a / turns * 2) * sin(PI * s));
  float rad = r * sin(PI * s);
  return roty(rotx(vec3(rad * cos(a), r * z, rad * sin(a)), tilt), ang);
}
` },
    { name: 'Sphere in a sphere', desc: 'A small spiral sphere turning inside a large faint one.', code: `slider turns(4, 30, 14);
slider inner(0.1, 0.8, 0.3);
slider pulse(0, 0.5, 0.15);
slider tilt(-1.6, 1.6, 0.5);
slider spin(-1, 1, 0.1);
float ang = 0;
void setup() { copies = 2; }
void frame() { ang = ang + TAU * spin * dt; }
vec3 point(float t) {
  float s = tri(t / TAU);
  float z = 0 - cos(PI * s);
  float big = copy < 0.5 ? 1 : 0;
  float r = big > 0.5 ? 0.85 : 0.85 * inner * (1 + pulse * sin(time * 3));
  float a = (big > 0.5 ? turns : turns * 0.6) * TAU * s;
  dotted = 0;
  return roty(rotx(vec3(r * sin(PI * s) * cos(a), r * z, r * sin(PI * s) * sin(a)), tilt * (big > 0.5 ? 1 : -1)), ang * (big > 0.5 ? 1 : -2.5));
}
` },
    { name: 'Pull apart', desc: 'Stretches any object along its height like a coiled spring and lets it snap back, with a twist.', code: `slider pull(0, 1.5, 0.6);
slider speed(0.05, 4, 0.5);
slider twist(-3, 3, 1);
vec3 warp(vec3 p, float u) {
  float k = pull * (0.5 - 0.5 * cos(TAU * speed * time));
  float s = 1 / (1 + k);
  vec3 q = roty(vec3(p.x * mix(1, 0.6, k / 1.5), p.y * (1 + k), p.z * mix(1, 0.6, k / 1.5)), twist * k * p.y);
  return q * s;
}
` },
    { name: 'Slice apart', desc: 'Cuts any object into bands that drift apart and close up again.', code: `slider bands(2, 16, 6);
slider gap(0, 0.6, 0.25);
slider speed(0.05, 4, 0.4);
slider shear(-1, 1, 0);
vec3 warp(vec3 p, float u) {
  float k = gap * (0.5 - 0.5 * cos(TAU * speed * time));
  float b = floor((p.y * 0.5 + 0.5) * bands) / bands - 0.5;
  return vec3((p.x + shear * b * k * 2) * (1 - k * 0.5), (p.y + b * k * 2) * (1 - k * 0.5), p.z);
}
` },
    { name: 'Spherize', desc: 'Morphs any object toward a ball and back.', code: `slider amount(0, 1, 1);
slider speed(0, 4, 0.3);
slider size(0.3, 1, 0.75);
vec3 warp(vec3 p, float u) {
  float k = amount * (speed > 0.001 ? 0.5 - 0.5 * cos(TAU * speed * time) : 1);
  float l = length(p) + 0.0001;
  return mix(1, size / l, k) * p;
}
` }
  ] },
  { cat: 'Wave fields', items: [
    { name: 'Ridgelines', desc: 'A stack of wavy lines seen from above, each one hidden where a nearer ridge rises in front of it. Two waves are added together; bow makes them tighter toward the back, shift slides each line against the next, run moves them along, and hiders sets how many lines in front can hide a line.', code: `slider lines(1, 40, 20);
slider vol1(0, 0.5, 0.125);
slider freq1(0, 8, 1.25);
slider run1(0, 1, 0);
slider shift1(-1, 1, -0.413);
slider bow1(-1, 1, 0.266);
slider vol2(0, 0.5, 0);
slider freq2(0, 8, 3.024);
slider run2(0, 1, 0.575);
slider shift2(-1, 1, -1);
slider bow2(-1, 1, 0.234);
slider fall(0, 1, 0.014);
slider yvol(0, 0.5, 0);
slider yfreq(0, 2, 0.496);
slider yphas(0, 1, 0.401);
slider hiders(0, 16, 7);
float N = 20;
/* the height of the surface at x, for the line whose resting height is y */
float func(float x, float y) {
  float f = y;
  if (vol1 > 0.0005) { f = f + sin((x * freq1 * pow(2, y * bow1 * 3) + run1 + shift1 * y * N) * TAU) * vol1; }
  if (vol2 > 0.0005) { f = f + sin((x * freq2 * pow(2, y * bow2 * 3) + run2 + shift2 * y * N) * TAU) * vol2; }
  return f;
}
/* the resting height of line i; fall slides the whole stack down by up to two lines */
float yps(float i) {
  float f = (i + 1 - 2 * fall) / (N + 1) * 2 - 1;
  if (yvol > 0.0005) { f = f + sin((f * yfreq + yphas) * TAU) * yvol; }
  return f;
}
void frame() { N = floor(lines + 0.5); }
vec2 point(float t) {
  float q = t / TAU * N;
  float idx = min(N - 1, floor(q));
  float f = q - idx;
  float x = (mod(idx, 2) < 0.5 ? f : 1 - f) * 2 - 1;
  float y = 0 - 10;
  float h = floor(hiders + 0.5);
  for (float i = 0; i <= h; i = i + 1) { y = max(y, func(x, yps(idx - i))); }
  pen = f > 0.012 && f < 0.988;
  return vec2(x * 0.92, y * 0.8);
}
` },
    { name: 'Mountain ridges', desc: 'Rolling hills drawn as ridgelines that drift toward you, with nearer hills hiding the ones behind.', code: `slider lines(4, 32, 16);
slider height(0, 0.6, 0.28);
slider rough(0.5, 6, 2.2);
slider drift(-2, 2, 0.3);
slider slide(-2, 2, 0.15);
slider hiders(0, 12, 6);
float N = 16;
float off = 0;
float land(float x, float row) {
  float k = row * 1.7;
  return height * (noise(x * rough + k + time * slide) * 0.7 + noise(x * rough * 2.3 + k * 2.1) * 0.3) * (0.4 + 0.6 * (1 - abs(x)));
}
void frame() { N = floor(lines + 0.5); off = fract(time * drift * 0.2); }
vec2 point(float t) {
  float q = t / TAU * N;
  float idx = min(N - 1, floor(q));
  float f = q - idx;
  float x = (mod(idx, 2) < 0.5 ? f : 1 - f) * 2 - 1;
  float y = 0 - 10;
  float h = floor(hiders + 0.5);
  for (float i = 0; i <= h; i = i + 1) {
    float row = idx - i;
    float base = (row + off) / N * 1.5 - 0.9;
    y = max(y, base + land(x, row - floor(time * drift * 0.2)));
  }
  pen = f > 0.012 && f < 0.988;
  return vec2(x * 0.92, y);
}
` },
    { name: 'Pulsar ridges', desc: 'Stacked lines with a restless burst in the middle of each, nearer lines hiding the ones behind: the classic radio-pulsar chart.', code: `slider lines(6, 40, 24);
slider burst(0, 0.5, 0.22);
slider width(0.1, 1, 0.45);
slider detail(1, 12, 5);
slider speed(0, 3, 0.4);
slider hiders(0, 12, 6);
float N = 24;
float peak(float x, float row) {
  float env = exp(0 - x * x / (width * width * 0.5));
  float n = noise(x * detail + row * 9.7 + time * speed) * 0.65 + noise(x * detail * 2.7 + row * 4.3 - time * speed * 1.3) * 0.35;
  return burst * env * n * n * 2;
}
void frame() { N = floor(lines + 0.5); }
vec2 point(float t) {
  float q = t / TAU * N;
  float idx = min(N - 1, floor(q));
  float f = q - idx;
  float x = (mod(idx, 2) < 0.5 ? f : 1 - f) * 2 - 1;
  float y = 0 - 10;
  float h = floor(hiders + 0.5);
  for (float i = 0; i <= h; i = i + 1) { float row = idx - i; y = max(y, (row + 0.5) / N * 1.7 - 0.9 + peak(x, row)); }
  pen = f > 0.012 && f < 0.988;
  return vec2(x * 0.8, y);
}
` },
    { name: 'Hide behind', desc: 'Stacks copies of any object like sheets of card: each copy hides the part of the one behind that it covers from below.', code: `slider sheets(2, 12, 6);
slider spacing(0.02, 0.4, 0.18);
slider sway(0, 0.4, 0.1);
slider speed(0, 3, 0.5);
slider sync(0, 1, 0);      // 1: the sway follows the tempo, speed = sways per bar
float clock = 0;
void frame() { copies = floor(sheets); clock = sync > 0.5 ? beat / 4 * TAU : time; }
vec3 warp(vec3 p, float u) {
  float n = floor(sheets);
  float k = copy - (n - 1) * 0.5;
  float x = p.x * 0.6 + sway * sin(clock * speed + copy * 0.8);
  float y = p.y * 0.5 + k * spacing;
  /* a point is hidden when the sheet in front (the next one down) reaches above it here */
  float front = (k - 1) * spacing + 0.5 * sqrt(max(0, 1 - (x - sway * sin(clock * speed + (copy - 1) * 0.8)) * (x - sway * sin(clock * speed + (copy - 1) * 0.8)) / 0.36)) * 0.6;
  pen = copy < 0.5 || y > front;
  return vec3(x, y, p.z * 0.5);
}
` }
  ] },
  { cat: 'Figures and journeys', items: [
    { name: 'Cycling stick man', desc: 'A stick man riding a bicycle: the wheels turn, the pedals go round and his knees follow them.', code: `slider cadence(0, 3, 1);
slider lean(0, 0.3, 0.1);
slider bounce(0, 0.05, 0.012);
slider size(0.4, 1.1, 0.9);
float th = 0;
void setup() { copies = 12; }
void frame() { th = th + TAU * cadence * dt; }
/* a path through three points: a at u = 0, b in the middle, c at u = 1 */
vec2 bend(vec2 a, vec2 b, vec2 c, float u) { return u < 0.5 ? a + (b - a) * (u * 2) : b + (c - b) * (u * 2 - 1); }
/* where the knee must be, given the hip, the foot and the two leg lengths */
vec2 knee(vec2 hip, vec2 foot) {
  vec2 d = foot - hip;
  float l = max(0.001, length(d));
  /* thigh and shin are each 0.36 long, a little more than the furthest pedal needs, so the knee never locks straight */
  float a = clamp(l / 2, 0, 0.36);
  float h = sqrt(max(0, 0.1296 - a * a));
  /* the knee goes to the front of the leg (the rider faces right) */
  return hip + d * (a / l) + vec2(0 - d.y, d.x) * (h / l);
}
vec2 point(float t) {
  float u = tri(t / TAU);
  vec2 c = vec2(0 - 0.02, 0 - 0.55);
  vec2 hip = vec2(0 - 0.2, 0 - 0.02 + bounce * sin(th * 2));
  vec2 sh = hip + vec2(0.3 + lean, 0.56);
  vec2 p = vec2(0, 0);
  if (copy < 0.5) { p = vec2(0 - 0.55 + 0.3 * cos(t - th), 0 - 0.55 + 0.3 * sin(t - th)) * (1 - 0.22 * step(0.5, fract(t / TAU * 8))); }
  else if (copy < 1.5) { p = vec2(0.55 + 0.3 * cos(t - th), 0 - 0.55 + 0.3 * sin(t - th)) * 1; }
  else if (copy < 2.5) { p = bend(vec2(0 - 0.55, 0 - 0.55), c, vec2(0.34, 0 - 0.12), u); }
  else if (copy < 3.5) { p = bend(vec2(0.34, 0 - 0.12), vec2(0 - 0.18, 0 - 0.12), vec2(0 - 0.55, 0 - 0.55), u); }
  else if (copy < 4.5) { p = bend(vec2(0.55, 0 - 0.55), vec2(0.34, 0 - 0.12), vec2(0.4, 0.04), u); }
  else if (copy < 5.5) { p = bend(vec2(0 - 0.18, 0 - 0.12), hip, hip + vec2(0.06, 0), u); }
  else if (copy < 6.5) { p = sh + vec2(0.07, 0.14) + vec2(0.11 * cos(t), 0.11 * sin(t)); }
  else if (copy < 7.5) { p = bend(hip, sh, sh + vec2(0.04, 0.05), u); }
  else if (copy < 8.5) { p = bend(sh, vec2(0.26, 0.24), vec2(0.4, 0.04), u); }
  else if (copy < 9.5) { vec2 f = c + vec2(0.1 * cos(0 - th), 0.1 * sin(0 - th)); p = bend(hip, knee(hip, f), f, u); }
  else if (copy < 10.5) { vec2 f = c - vec2(0.1 * cos(0 - th), 0.1 * sin(0 - th)); p = bend(hip, knee(hip, f), f, u); }
  else { p = bend(c + vec2(0.1 * cos(0 - th), 0.1 * sin(0 - th)), c, c - vec2(0.1 * cos(0 - th), 0.1 * sin(0 - th)), u); }
  if (copy < 0.5) { p = vec2(0 - 0.55 + 0.3 * cos(t - th), 0 - 0.55 + 0.3 * sin(t - th)); }
  return p * size;
}
` },
    { name: 'Karate stick man', desc: 'A stick man in a fighting stance who throws a punch, then a high kick, in time with the tempo.', code: `slider beats(1, 8, 2);
slider snap(1, 12, 6);
slider reach(0.6, 1.2, 1);
slider size(0.4, 1.1, 0.9);
float wp = 0;
float wk = 0;
void setup() { copies = 6; }
void frame() {
  float ph = fract(beat / beats);
  /* first half of the cycle: punch out and back; second half: kick out and back */
  wp = ph < 0.5 ? pow(sin(PI * ph * 2), 1 / snap * 3) : 0;
  wk = ph >= 0.5 ? pow(sin(PI * (ph - 0.5) * 2), 1 / snap * 3) : 0;
}
vec2 bend(vec2 a, vec2 b, vec2 c, float u) { return u < 0.5 ? a + (b - a) * (u * 2) : b + (c - b) * (u * 2 - 1); }
/* a joint: where it is in the stance, at full punch and at full kick */
vec2 j(float sx, float sy, float px, float py, float kx, float ky) { return vec2(sx + (px - sx) * wp + (kx - sx) * wk, sy + (py - sy) * wp + (ky - sy) * wk); }
vec2 point(float t) {
  float u = tri(t / TAU);
  vec2 neck = j(0, 0.55, 0.06, 0.53, 0 - 0.2, 0.56);
  vec2 hip = j(0 - 0.04, 0.05, 0 - 0.02, 0.05, 0 - 0.1, 0.1);
  vec2 p = vec2(0, 0);
  if (copy < 0.5) { p = neck + vec2(0, 0.17) + vec2(0.12 * cos(t), 0.12 * sin(t)); }
  else if (copy < 1.5) { p = bend(neck, (neck + hip) * 0.5, hip, u); }
  else if (copy < 2.5) { p = bend(neck, j(0.2, 0.36, 0.44 * reach, 0.52, 0 - 0.02, 0.4), j(0.3, 0.56, 0.9 * reach, 0.52, 0.14, 0.56), u); }
  else if (copy < 3.5) { p = bend(neck, j(0 - 0.16, 0.34, 0 - 0.2, 0.32, 0 - 0.42, 0.36), j(0.06, 0.46, 0, 0.34, 0 - 0.3, 0.54), u); }
  else if (copy < 4.5) { p = bend(hip, j(0.22, 0 - 0.42, 0.28, 0 - 0.4, 0.36 * reach, 0.2), j(0.3, 0 - 0.95, 0.34, 0 - 0.95, 0.92 * reach, 0.36), u); }
  else { p = bend(hip, j(0 - 0.3, 0 - 0.42, 0 - 0.34, 0 - 0.42, 0 - 0.2, 0 - 0.42), j(0 - 0.5, 0 - 0.95, 0 - 0.58, 0 - 0.95, 0 - 0.3, 0 - 0.95), u); }
  return p * size;
}
` },
    { name: 'City flight', desc: 'Flying low along a road between tall blocks of every height and width, built without end on both sides as you go.', code: `slider buildings(4, 28, 16);
slider speed(0, 4, 1);
slider tallest(0.5, 4, 2.2);
slider widest(0.2, 1.5, 0.8);
slider street(0.3, 2, 0.8);
slider altitude(0, 1.5, 0.35);
slider bank(0, 0.5, 0.12);
slider view(0.5, 2, 1);
float n = 16;
float trip = 0;
float tilt = 0;
void frame() { n = floor(buildings / 2) * 2; copies = n + 2; trip = trip + speed * dt; tilt = bank * sin(time * 0.4); }
float bit(float m, float i) { return mod(floor(m / pow(2, i)), 2); }
/* turns a point in the street into a point on the screen; lifts the pen for anything behind the viewer */
vec2 see(vec3 q) {
  float z = max(0.12, q.z);
  if (q.z < 0.12) { pen = 0; }
  return rot(vec2(q.x / z, (q.y - altitude) / z) * view, tilt);
}
vec2 point(float t) {
  float u = t / TAU;
  float far = n * 0.5 * 1.4 + 0.6;
  if (copy < 0.5) {
    /* the two kerbs */
    float k = tri(u * 2);
    return see(vec3((u < 0.5 ? 0 - street : street), 0 - 0.6, 0.15 + k * far));
  }
  if (copy < 1.5) {
    /* dashes down the middle, sliding toward you */
    float d = u * 12;
    float i = floor(d);
    float f = d - i;
    pen = f > 0.1 && f < 0.6;
    return see(vec3(0, 0 - 0.6, (i + f - fract(trip / 1.4) ) * far / 12 + 0.15));
  }
  float b = copy - 2;
  float side = mod(b, 2) < 0.5 ? 0 - 1 : 1;
  float slot = floor(b / 2);
  float step1 = floor(trip / 1.4);
  float id = slot + step1 + side * 77;
  float z0 = (slot + 1 - fract(trip / 1.4)) * 1.4 - 0.9;
  float w = 0.25 + widest * hash(id * 3.1);
  float h = 0.4 + tallest * hash(id * 7.7 + 5) * hash(id * 1.3 + 2) * 1.6;
  float dp = 0.5 + 0.7 * hash(id * 5.3 + 9);
  float k2 = u * 15;
  float i2 = min(14, floor(k2));
  float f2 = k2 - i2;
  vec3 a = vec3(bit(4038, i2), bit(32268, i2), bit(56160, i2));
  vec3 c = vec3(bit(4038, i2 + 1), bit(32268, i2 + 1), bit(56160, i2 + 1));
  vec3 q = a + (c - a) * f2;
  vec2 r = see(vec3(side * (street + 0.15 + q.x * w), 0 - 0.6 + q.y * h, z0 + q.z * dp));
  /* a block that has reached the viewer is dropped whole, so no stray lines cross the view */
  if (z0 < 0.3) { pen = 0; }
  return r;
}
` },
    { name: 'Pyramid flight', desc: 'Flying low along a desert road between pyramids of every size, built without end on both sides.', code: `// Flying low along a desert road between pyramids of every size, built without end on both sides.
slider pyramids(4, 28, 14);
slider speed(0, 4, 1);
slider tallest(0.3, 3, 1.4);
slider widest(0.3, 2, 1.1);
slider street(0.3, 2, 0.8);
slider altitude(0, 1.5, 0.35);
slider bank(0, 0.5, 0.12);
slider view(0.5, 2, 1);
float n = 16;
float trip = 0;
float tilt = 0;
void frame() { n = floor(pyramids / 2) * 2; copies = n + 2; trip = trip + speed * dt; tilt = bank * sin(time * 0.4); }
/* a pyramid in a unit box: the base square, then up to the apex and down each side (10 corners, 9 edges) */
vec3 pcorner(float j) {
  if (j < 1) return vec3(0, 0, 0); if (j < 2) return vec3(1, 0, 0); if (j < 3) return vec3(1, 0, 1); if (j < 4) return vec3(0, 0, 1);
  if (j < 5) return vec3(0, 0, 0); if (j < 6) return vec3(0.5, 1, 0.5); if (j < 7) return vec3(1, 0, 1); if (j < 8) return vec3(1, 0, 0);
  if (j < 9) return vec3(0.5, 1, 0.5); return vec3(0, 0, 1);
}
/* turns a point in the street into a point on the screen; lifts the pen for anything behind the viewer */
vec2 see(vec3 q) {
  float z = max(0.12, q.z);
  if (q.z < 0.12) { pen = 0; }
  return rot(vec2(q.x / z, (q.y - altitude) / z) * view, tilt);
}
vec2 point(float t) {
  float u = t / TAU;
  float far = n * 0.5 * 1.4 + 0.6;
  if (copy < 0.5) {
    /* the two kerbs */
    float k = tri(u * 2);
    return see(vec3((u < 0.5 ? 0 - street : street), 0 - 0.6, 0.15 + k * far));
  }
  if (copy < 1.5) {
    /* dashes down the middle, sliding toward you */
    float d = u * 12;
    float i = floor(d);
    float f = d - i;
    pen = f > 0.1 && f < 0.6;
    return see(vec3(0, 0 - 0.6, (i + f - fract(trip / 1.4) ) * far / 12 + 0.15));
  }
  float b = copy - 2;
  float side = mod(b, 2) < 0.5 ? 0 - 1 : 1;
  float slot = floor(b / 2);
  float step1 = floor(trip / 1.4);
  float id = slot + step1 + side * 77;
  float z0 = (slot + 1 - fract(trip / 1.4)) * 1.4 - 0.9;
  float w = 0.35 + widest * hash(id * 3.1);
  float h = w * (0.6 + tallest * 0.55 * hash(id * 7.7 + 5));
  float k2 = u * 9;
  float i2 = min(8, floor(k2));
  float f2 = k2 - i2;
  vec3 a = pcorner(i2);
  vec3 c = pcorner(i2 + 1);
  vec3 q = a + (c - a) * f2;
  float dp = w;
  vec2 r = see(vec3(side * (street + 0.15 + q.x * w), 0 - 0.6 + q.y * h, z0 + q.z * dp));
  /* a block that has reached the viewer is dropped whole, so no stray lines cross the view */
  if (z0 < 0.3) { pen = 0; }
  return r;
}
` },
    { name: 'Highway race', desc: 'A sports car races ahead down a three-lane highway, changing lanes on the beat, between endless tall blocks. Add Sports car to the layer as added shape 1.', code: `// Racing down a three-lane highway behind a sports car that changes lanes on the beat, between endless tall blocks.
// Add Sports car as added shape 1 (the Highway race preset does); without it a simple shape stands in.
slider buildings(4, 28, 16);
slider speed(0, 4, 1);
slider tallest(0.5, 4, 2.2);
slider widest(0.2, 1.5, 0.8);
slider street(0.6, 2, 1.2);
slider altitude(0, 1.5, 0.35);
slider bank(0, 0.5, 0.12);
slider view(0.5, 2, 1);
slider lane_change(1, 16, 4);   // beats between lane changes
slider car_size(0.2, 1, 0.65);
slider car_ahead(1, 4, 1.6);  // how far in front the car races
float n = 16;
float trip = 0;
float tilt = 0;
float carx = 0, roll = 0;
void frame() {
  n = floor(buildings / 2) * 2; copies = n + 3;
  float c = floor(beat / lane_change), f = clamp(beat - c * lane_change, 0, 1);
  float l0 = floor(hash(c + 0.37) * 3) - 1, l1 = floor(hash(c + 1.37) * 3) - 1;
  float e = smoothstep(0, 1, f);
  carx = (l0 + (l1 - l0) * e) * street * 0.62;
  roll = (l1 - l0) * sin(PI * f) * 0.18;
  trip = trip + speed * dt; tilt = bank * sin(time * 0.4);
}
float bit(float m, float i) { return mod(floor(m / pow(2, i)), 2); }
/* turns a point in the street into a point on the screen; lifts the pen for anything behind the viewer */
vec2 see(vec3 q) {
  float z = max(0.12, q.z);
  if (q.z < 0.12) { pen = 0; }
  return rot(vec2(q.x / z, (q.y - altitude) / z) * view, tilt);
}
vec2 point(float t) {
  float u = t / TAU;
  float far = n * 0.5 * 1.4 + 0.6;
  if (copy < 0.5) {
    /* the two kerbs */
    float k = tri(u * 2);
    return see(vec3((u < 0.5 ? 0 - street : street), 0 - 0.6, 0.15 + k * far));
  }
  if (copy < 1.5) {
    /* two lines of dashes, between the three lanes, sliding toward you */
    float lx = u < 0.5 ? 0 - street / 3 : street / 3;
    float d = fract(u * 2) * 12;
    float i = floor(d);
    float f = d - i;
    pen = f > 0.1 && f < 0.6;
    return see(vec3(lx, 0 - 0.6, (i + f - fract(trip / 1.4) ) * far / 12 + 0.15));
  }
  if (copy < 2.5) {
    /* the sports car ahead (added shape 1, seen from behind), changing lanes on the beat */
    vec3 q = vec3(0, 0, 0);
    if (shapes() > 0) { q = shape(1, u); if (shapegap(1, u) > 0.5) { pen = 0; } }
    else { float a = u * TAU; q = vec3(0.85 * cos(a), 0.2 * sin(a * 2), 0.38 * sin(a)); }
    vec2 side = rot(vec2(q.z, q.y + 0.29), roll) * car_size;
    float bob = 0.008 * sin(time * 23);
    return see(vec3(carx + side.x, 0 - 0.6 + side.y + bob, car_ahead + q.x * car_size));
  }
  float b = copy - 3;
  float side = mod(b, 2) < 0.5 ? 0 - 1 : 1;
  float slot = floor(b / 2);
  float step1 = floor(trip / 1.4);
  float id = slot + step1 + side * 77;
  float z0 = (slot + 1 - fract(trip / 1.4)) * 1.4 - 0.9;
  float w = 0.25 + widest * hash(id * 3.1);
  float h = 0.4 + tallest * hash(id * 7.7 + 5) * hash(id * 1.3 + 2) * 1.6;
  float dp = 0.5 + 0.7 * hash(id * 5.3 + 9);
  float k2 = u * 15;
  float i2 = min(14, floor(k2));
  float f2 = k2 - i2;
  vec3 a = vec3(bit(4038, i2), bit(32268, i2), bit(56160, i2));
  vec3 c = vec3(bit(4038, i2 + 1), bit(32268, i2 + 1), bit(56160, i2 + 1));
  vec3 q = a + (c - a) * f2;
  vec2 r = see(vec3(side * (street + 0.15 + q.x * w), 0 - 0.6 + q.y * h, z0 + q.z * dp));
  /* a block that has reached the viewer is dropped whole, so no stray lines cross the view */
  if (z0 < 0.3) { pen = 0; }
  return r;
}
` },
    { name: 'Drive by', desc: 'Sends any object across the screen like a passing car, with a little bounce on the road.', code: `slider speed(-3, 3, 0.6);
slider bounce(0, 0.1, 0.02);
slider size(0.2, 1, 0.5);
vec3 warp(vec3 p, float u) {
  float x = fract(time * abs(speed) * 0.25) * 3 - 1.5;
  return vec3(p.x * size + (speed < 0 ? 0 - x : x), p.y * size + bounce * abs(sin(time * 9)), p.z * size);
}
` },
    { name: 'Chop', desc: 'Swings any object down and back like an axe, in time with the tempo.', code: `slider beats(0.5, 8, 1);
slider swing(0, 2.5, 1.4);
slider snap(1, 8, 4);
vec3 warp(vec3 p, float u) {
  float ph = fract(beat / beats);
  float a = swing * (ph < 0.25 ? pow(ph * 4, snap) : pow(1 - (ph - 0.25) / 0.75, 2));
  vec3 q = rot(vec3(p.x, p.y + 0.9, p.z), 0 - a);
  return vec3(q.x, q.y - 0.9, q.z) * 0.8;
}
` },
    { name: 'Crawl', desc: 'Makes any creature wriggle from side to side as it creeps forward and round again.', code: `slider wriggle(0, 0.4, 0.15);
slider waves(0.5, 4, 1.5);
slider speed(0, 4, 1.2);
slider creep(0, 1, 0.3);
vec3 warp(vec3 p, float u) {
  float y = p.y * 0.7;
  float x = p.x * 0.7 + wriggle * sin(waves * PI * p.y - time * speed * 3) * (0.3 + 0.7 * (1 - (p.y + 1) * 0.5));
  y = mod(y + time * speed * creep * 0.3 + 1.2, 2.4) - 1.2;
  return vec3(x, y, p.z * 0.7);
}
` },
    { name: 'Orbit and spin', desc: 'Carries any object round a wide orbit while it turns on its own axis, like a satellite.', code: `slider orbit(0, 0.9, 0.4);
slider year(0.02, 2, 0.15);
slider day(-2, 2, 0.4);
slider size(0.1, 1, 0.55);
slider tilt(-1.5, 1.5, 0.4);
vec3 warp(vec3 p, float u) {
  vec3 q = roty(p * size, TAU * day * time);
  float a = TAU * year * time;
  vec3 c = rotx(vec3(orbit * cos(a), 0, orbit * sin(a)), tilt);
  return vec3(q.x + c.x, q.y + c.y, q.z + c.z);
}
` }
  ] },
  { cat: 'Infinite', items: [
    { name: 'Infinite sine wave', desc: 'A sine wave that scrolls past for ever. Add a second and third wave on top for richer shapes.', code: `slider waves(0.5, 16, 3);
slider height(0, 0.9, 0.5);
slider speed(-4, 4, 0.5);
slider second(0, 1, 0);
slider third(0, 1, 0);
slider tilt(-90, 90, 0);
vec2 point(float t) {
  float x = tri(t / TAU) * 2 - 1;
  float ph = waves * PI * x - TAU * speed * time;
  float y = sin(ph) + second * 0.5 * sin(2 * ph + time) + third * 0.33 * sin(3 * ph - time * 0.7);
  return rot(vec2(x, height * y / (1 + second * 0.5 + third * 0.33)), tilt * PI / 180);
}
` },
    { name: 'Infinite wave', desc: 'An endless scrolling wave you can morph: sine, triangle, square, sawtooth.', code: `slider shape(0, 3, 1);
slider waves(0.5, 16, 3);
slider height(0, 0.9, 0.5);
slider speed(-4, 4, 0.5);
float wave(float ph, float k) {
  float f = fract(ph);
  if (k < 0.5) { return sin(TAU * f); }
  if (k < 1.5) { return 1 - 4 * abs(f - 0.5); }
  if (k < 2.5) { return f < 0.5 ? 1 : -1; }
  return 2 * f - 1;
}
vec2 point(float t) {
  float x = tri(t / TAU) * 2 - 1;
  float ph = waves * 0.5 * x - speed * time;
  float k = floor(shape);
  float y = mix(wave(ph, k), wave(ph, min(3, k + 1)), shape - k);
  return vec2(x, height * y);
}
` },
    { name: 'Infinite lines', desc: 'Parallel lines that stream across the screen without end, at any angle.', code: `slider lines(1, 40, 12);
slider angle(0, 180, 0);
slider speed(-3, 3, 0.3);
slider reach(0.2, 1, 0.9);
vec2 point(float t) {
  float n = floor(lines);
  float k = t / TAU * n;
  float i = floor(k);
  float f = k - i;
  float x = (mod(i, 2) < 0.5 ? f : 1 - f) * 2 * reach - reach;
  float y = (fract((i + 0.5) / n + time * speed * 0.2) * 2 - 1) * reach;
  pen = f > 0.03 && f < 0.97;
  return rot(vec2(x, y), angle * PI / 180);
}
` },
    { name: 'Infinite grid floor', desc: 'A floor of lines rushing toward you to the horizon, for ever.', code: `slider rows(2, 14, 8);
slider columns(2, 14, 8);
slider speed(-4, 4, 1);
slider horizon(-0.2, 0.8, 0.3);
slider sway(0, 1, 0);
void setup() { copies = 2; }
vec2 point(float t) {
  float u = t / TAU;
  float off = fract(time * speed);
  float sx = sway * 0.5 * sin(time * 0.6);
  if (copy < 0.5) {
    float n = floor(rows);
    float k = u * n;
    float i = floor(k);
    float f = k - i;
    float z = 1 + (i + 1 - off) * 0.6;
    pen = f > 0.03 && f < 0.97;
    return vec2((mod(i, 2) < 0.5 ? f : 1 - f) * 2 - 1, horizon - (horizon + 1) / z);
  }
  float m = floor(columns);
  float k2 = u * m;
  float j = floor(k2);
  float g = k2 - j;
  float zz = mix(1, 1 + floor(rows) * 0.6, mod(j, 2) < 0.5 ? g : 1 - g);
  float x = ((j + 0.5) / m * 2 - 1) * 2.2 / zz + sx * (1 - 1 / zz);
  pen = g > 0.03 && g < 0.97 && abs(x) < 1;
  return vec2(clamp(x, -1, 1), horizon - (horizon + 1) / zz);
}
` },
    { name: 'Infinite tunnel', desc: 'Rings fly toward you down an endless tunnel. Choose how many sides and how much it twists.', code: `slider rings(2, 16, 9);
slider sides(3, 24, 24);
slider speed(-3, 3, 0.6);
slider twist(-1, 1, 0.15);
slider sway(0, 0.6, 0.2);
void frame() { copies = floor(rings); }
vec2 point(float t) {
  float n = floor(sides);
  float z = 0.8 + (copy + 1 - fract(time * speed)) * 0.55;
  float k = t / TAU * n;
  float i = floor(k);
  float f = k - i;
  float a0 = i * TAU / n + twist * z;
  float a1 = a0 + TAU / n;
  float r = 1.1 / z;
  float cx = sway * sin(time * 0.5 + z * 0.6) * (1 - 1 / z);
  float cy = sway * cos(time * 0.37 + z * 0.5) * (1 - 1 / z);
  return vec2(cx + r * mix(cos(a0), cos(a1), f), cy + r * mix(sin(a0), sin(a1), f));
}
` },
    { name: 'Infinite spiral', desc: 'A spiral you fall into for ever: it keeps growing out of its own centre.', code: `slider arms(1, 6, 2);
slider tightness(0.05, 0.5, 0.18);
slider speed(-2, 2, 0.3);
void frame() { copies = floor(arms); }
vec2 point(float t) {
  float u = tri(t / TAU);
  float th = u * 40;
  float r = 0.012 * exp(tightness * th);
  float a = th + copy * TAU / floor(arms) - TAU * speed * time;
  pen = r < 1.05;
  r = min(r, 1.05);
  return vec2(r * cos(a), r * sin(a));
}
` },
    { name: 'Infinite helix', desc: 'An endless coil turning in space, like a spring with no ends. Add a second strand for a double helix.', code: `slider turns(1, 20, 6);
slider radius(0.05, 0.6, 0.3);
slider speed(-4, 4, 0.5);
slider strands(1, 2, 1);
slider tilt(-1.5, 1.5, 0.3);
slider swing(-1.5, 1.5, 0.4);
void frame() { copies = floor(strands + 0.5); }
vec3 point(float t) {
  float x = tri(t / TAU) * 2 - 1;
  float a = turns * PI * x - TAU * speed * time + copy * PI;
  return roty(rotx(vec3(x, radius * sin(a), radius * cos(a)), tilt), swing);
}
` },
    { name: 'Infinite beads', desc: 'A never-ending string of circles rolling past, swelling as they cross the middle.', code: `slider beads(2, 16, 7);
slider size(0.02, 0.25, 0.1);
slider speed(-3, 3, 0.3);
slider wave(0, 0.6, 0.2);
void frame() { copies = floor(beads); }
vec2 point(float t) {
  float n = floor(beads);
  float x = fract((copy + 0.5) / n + time * speed * 0.2) * 2.4 - 1.2;
  float r = size * (0.4 + 0.6 * cos(clamp(x, -1.2, 1.2) * PI / 2.4));
  pen = abs(x) < 1.1;
  return vec2(x + r * cos(t), wave * sin(x * 4 + time) + r * sin(t));
}
` },
    { name: 'Infinite zoom squares', desc: 'Squares grow out of the centre one after another, turning as they come, without end.', code: `slider squares(2, 14, 7);
slider sides(3, 8, 4);
slider speed(-2, 2, 0.4);
slider turn(-1, 1, 0.25);
void frame() { copies = floor(squares); }
vec2 point(float t) {
  float n = floor(sides);
  float d = (copy + fract(time * speed)) / floor(squares);
  float r = 1.05 * d * d;
  float k = t / TAU * n;
  float i = floor(k);
  float f = k - i;
  float a0 = i * TAU / n + turn * d * TAU;
  float a1 = a0 + TAU / n;
  return vec2(r * mix(cos(a0), cos(a1), f), r * mix(sin(a0), sin(a1), f));
}
` }
  ] },
  { cat: 'Glyphs and lattices', items: [
    { name: 'Glyph cuts', desc: 'Hard cuts between eight signs in time with the tempo: ring, eye, peanut, gear, notched square, circuit line, bow tie and star. Rate is cuts per beat.', code: `slider rate(0.5, 8, 2);
slider shuffle(0, 1, 1);
slider size(0.3, 1, 0.8);
slider shake(0, 0.2, 0.01);
slider only(0, 8, 0);
float g = 0;
float sd = 0;
void frame() {
  sd = floor(beat * rate);
  g = shuffle > 0.5 ? floor(hash(sd) * 8) : mod(sd, 8);
  if (only > 0.5) { g = floor(only + 0.5) - 1; }
}
vec2 point(float t) {
  float u = t / TAU;
  vec2 p = vec2(cos(t), sin(t));
  if (g < 0.5) { p = rot(vec2(cos(t), (0.75 + 0.2 * hash(sd + 3)) * sin(t)), hash(sd + 5) * PI); }
  else if (g < 1.5) { float v = u < 0.5 ? 2 * u : 2 - 2 * u; p = vec2(2 * v - 1, (u < 0.5 ? 0.5 : -0.5) * sin(PI * v)); }
  else if (g < 2.5) { float r = 0.5 + 0.5 * abs(cos(t)); p = vec2(0.62 * r * sin(t), r * cos(t)); }
  else if (g < 3.5) { float r = 0.82 + (fract(u * 16) < 0.5 ? 0.09 : -0.09); p = vec2(r * cos(t + sd), r * sin(t + sd)); }
  else if (g < 4.5) { float r = 0.72 / max(abs(cos(t)), abs(sin(t))); r = r * (fract(u * 12 + 0.25) < 0.5 ? 1 : 0.72); p = vec2(r * cos(t), r * sin(t)); }
  else if (g < 5.5) { float x = tri(u) * 2 - 1; float b = abs(fract(x * 2.5 + 0.5) - 0.5) < 0.13 ? 1 : 0; p = vec2(x, b * 0.22 * (u < 0.5 ? 1 : -1) * (abs(x) < 0.3 ? 2 : 1)); }
  else if (g < 6.5) { p = vec2(sin(t), 0.5 * sin(2 * t)); }
  else { float c = cos(t); float q = sin(t); p = vec2(c * c * c, q * q * q); }
  return (p + vec2(shake * (noise(u * 50 + time * 40) - 0.5), shake * (noise(u * 50 + 9 + time * 40) - 0.5))) * size;
}
` },
    { name: 'Lattice morph', desc: 'A grid whose lines bow in and out, so squares turn into stars and diamonds. Add ripple, a crumple that re-rolls on the beat, and a hole pushed through the middle.', code: `slider cells(1, 8, 4);
slider pinch(-1, 1, 0);
slider morph(0, 1, 0.7);
slider morph_speed(0, 4, 0.25);
slider ripple(0, 0.3, 0);
slider crumple(0, 0.25, 0);
slider crumple_rate(0.25, 8, 2);
slider hole(0, 0.8, 0);
slider spin(-1, 1, 0);
float k = 0;
float ang = 0;
float sd = 0;
void setup() { copies = 2; }
void frame() { k = pinch + morph * sin(TAU * morph_speed * time); ang = ang + TAU * spin * dt; sd = floor(beat * crumple_rate) * 7.13; }
vec2 point(float t) {
  float c = floor(cells);
  float n = c + 1;
  float q = t / TAU * n;
  float i = floor(q);
  float f = q - i;
  float a = (mod(i, 2) < 0.5 ? f : 1 - f) * 2 - 1;
  float b = i / c * 2 - 1;
  float alt = mod(i, 2) < 0.5 ? 1 : -1;
  b = b + k * alt * sin(PI * c * (a * 0.5 + 0.5)) / c * 0.5;
  b = b + ripple * sin(6 * a + time * 3 + b * 4);
  vec2 p = copy < 0.5 ? vec2(a, b) : vec2(b, a);
  p = p * 0.85 + vec2(crumple * (noise(a * 9 + b * 5 + sd) - 0.5), crumple * (noise(a * 7 - b * 6 + sd + 40) - 0.5));
  float r = length(p) + 0.0001;
  if (r < hole) { p = p * (hole / r); }
  pen = f > 0.02 && f < 0.98;
  return rot(p, ang);
}
` },
    { name: 'Fractal border', desc: 'A polygon whose every side sprouts square teeth, then teeth on the teeth. Depth 1 on many sides is a gear; depth 3 on a square is a fractal island. Step makes the depth climb on each beat.', code: `slider sides(3, 24, 4);
slider depth(0, 4, 2);
slider inward(0, 1, 0);
slider step(0, 1, 0);
slider size(0.2, 1, 0.7);
slider spin(-1, 1, 0.02);
float D = 2;
float ang = 0;
void frame() {
  D = floor(depth + 0.5);
  if (step > 0.5) { D = mod(floor(beat), D + 1); }
  ang = ang + TAU * spin * dt;
}
vec2 point(float t) {
  float n = floor(sides);
  float q = t / TAU * n;
  float i = floor(q);
  float f = q - i;
  float b = inward > 0.5 ? -1 : 1;
  float x = 0;
  float y = 0;
  float s = 1;
  float dx = 1;
  float dy = 0;
  for (float L = 0; L < D; L = L + 1) {
    f = f * 5;
    float d = min(4, floor(f));
    f = f - d;
    s = s / 3;
    float ox = 0;
    float oy = 0;
    float tr = 0;
    if (d > 0.5 && d < 1.5) { ox = 1; tr = 1; }
    if (d > 1.5 && d < 2.5) { ox = 1; oy = 1; }
    if (d > 2.5 && d < 3.5) { ox = 2; oy = 1; tr = -1; }
    if (d > 3.5) { ox = 2; }
    float nx = 0 - dy * b;
    float ny = dx * b;
    x = x + s * (ox * dx + oy * nx);
    y = y + s * (ox * dy + oy * ny);
    if (tr > 0.5) { dx = nx; dy = ny; }
    if (tr < -0.5) { dx = 0 - nx; dy = 0 - ny; }
  }
  x = x + s * f * dx;
  y = y + s * f * dy;
  float a0 = i * TAU / n + ang;
  float a1 = a0 + TAU / n;
  vec2 A = vec2(cos(a0), sin(a0));
  vec2 T = vec2(cos(a1), sin(a1)) - A;
  return (A + T * x + vec2(T.y, 0 - T.x) * y) * size;
}
` },
    { name: 'Vesica eye', desc: 'An eye made of two arcs that blinks on the beat, with an iris and a pupil that looks around.', code: `slider open(0.05, 1, 0.55);
slider blink(0, 1, 0.6);
slider blink_beats(0.5, 8, 2);
slider iris(0, 0.6, 0.3);
slider look(0, 0.4, 0.15);
void setup() { copies = 3; }
vec2 point(float t) {
  float u = t / TAU;
  float b = fract(beat / blink_beats);
  float o = open * (1 - blink * exp(-18 * b));
  if (copy < 0.5) { float v = u < 0.5 ? 2 * u : 2 - 2 * u; return vec2(2 * v - 1, (u < 0.5 ? o : 0 - o) * 0.75 * sin(PI * v)) * 0.9; }
  float lx = look * sin(time * 0.7);
  float ly = look * 0.4 * sin(time * 1.1);
  float r = copy < 1.5 ? min(iris, o * 0.66) : min(iris, o * 0.66) * 0.4;
  return vec2(lx + r * cos(t), ly + r * sin(t));
}
` },
    { name: 'Peanut', desc: 'A ring that pinches at the waist into a peanut and then into two beads, and back.', code: `slider split(0, 1, 0.85);
slider split_speed(0, 4, 0.3);
slider split_amount(0, 100, 15);
slider upright(0, 1, 1);
vec2 point(float t) {
  float a = clamp(split * (1 + split_amount * 0.01 * sin(TAU * split_speed * time)), 0, 0.999);
  float c2 = cos(2 * t);
  float s2 = sin(2 * t);
  float r = sqrt(a * a * c2 + sqrt(max(0, 1 - a * a * a * a * s2 * s2))) * 0.68;
  return upright > 0.5 ? vec2(r * sin(t), r * cos(t)) : vec2(r * cos(t), r * sin(t));
}
` },
    { name: 'Polar wrap', desc: 'Bends any flat object round into a ring: left to right becomes round the circle, bottom to top becomes centre to rim. Wonderful on the Hilbert curve, grids and text.', code: `slider amount(0, 1, 1);
slider speed(0, 4, 0);
slider inner(0, 0.9, 0.4);
slider turns(0.25, 2, 1);
slider spin(-1, 1, 0.03);
float ang = 0;
void frame() { ang = ang + TAU * spin * dt; }
vec3 warp(vec3 p, float u) {
  float k = amount * (speed > 0.001 ? 0.5 - 0.5 * cos(TAU * speed * time) : 1);
  float a = (p.x * 0.5 + 0.5) * TAU * turns + ang;
  float r = mix(inner, 1, p.y * 0.5 + 0.5) * 0.95;
  return vec3(mix(p.x, r * cos(a), k), mix(p.y, r * sin(a), k), p.z * (1 - k));
}
` },
    { name: 'Centre hole', desc: 'Pushes a round hole through the middle of any object. The hole can punch open on every beat and close again.', code: `slider radius(0, 0.9, 0.4);
slider punch(0, 1, 0.5);
slider beats(0.25, 8, 1);
vec3 warp(vec3 p, float u) {
  float R = radius * (1 - punch * fract(beat / beats));
  float r = length(vec2(p.x, p.y)) + 0.0001;
  if (r < R) { p.x = p.x * R / r; p.y = p.y * R / r; }
  return p;
}
` },
    { name: 'Crumple', desc: 'Crushes the outline of any object into a jagged edge, re-crushed in steps that follow the tempo.', code: `slider amount(0, 0.4, 0.12);
slider detail(1, 40, 14);
slider rate(0.25, 8, 2);
slider smooth(0, 1, 0);
vec3 warp(vec3 p, float u) {
  float st = beat * rate;
  float s0 = floor(st) * 7.13;
  float m = smooth * fract(st);
  float nx = mix(noise(u * detail * 6 + s0), noise(u * detail * 6 + s0 + 7.13), m) - 0.5;
  float ny = mix(noise(u * detail * 6 + s0 + 50), noise(u * detail * 6 + s0 + 57.13), m) - 0.5;
  return vec3(p.x + amount * nx, p.y + amount * ny, p.z);
}
` },
    { name: 'Sparkle', desc: 'Scatters small bright knots around the object, re-scattered on the beat, like dust catching the light.', code: `slider amount(0, 0.6, 0.15);
slider spread(0, 0.8, 0.3);
slider knot(0.005, 0.08, 0.02);
slider rate(0.25, 8, 2);
vec3 warp(vec3 p, float u) {
  float cell = floor(u * 48);
  float f = fract(u * 48);
  float sd = cell * 3.7 + floor(beat * rate) * 31.3;
  if (hash(sd) < amount) {
    float a = hash(sd + 1) * TAU;
    float d = spread * hash(sd + 2) * hash(sd + 2);
    pen = f > 0.2;
    return vec3(d * cos(a) + knot * cos(f * TAU * 3), d * sin(a) + knot * sin(f * TAU * 2), 0);
  }
  pen = f > 0.06;
  return p;
}
` }
  ] },
  { cat: 'Classic live-code style', items: [
    { name: 'Spinning polygon', desc: 'A gen() script in the classic live-code style: ranged sliders, a whole-number slider, a switch and an oscillator.', code: `// Written in the classic live-code style: gen(t) with t from 0 to 1.
SLIDER(size, 0.2..1.2).setDefaultValue(0.8);
SLIDER_INT(sides, 3..12).setDefaultValue(5);
SLIDER(tilt, 0..90).setDefaultValue(35);
TOGGLE(star);
PHASOR(spin, 0..4).setDefaultValue(0.25);

vec3 gen(float t) {
  PhaseCut c = cut_equal(t, sides);
  vec3 p = polygon(t, sides, size);
  if (star) p *= 1 - 0.55 * tri(c.t, 0.5);
  p.rotate(spin.t * 360);
  p.rotate(tilt, vec3(1, 0, 0));
  return p;
}
` },
    { name: 'Object ripple', desc: 'Reads the layer\'s own object with input(t) and pushes it sideways in waves. Choose any object first.', code: `// input(t) gives the layer's object at phase t, so this changes whatever the layer shows.
SLIDER(depth, 0..0.4).setDefaultValue(0.12);
SLIDER_INT(waves, 1..24).setDefaultValue(8);
PHASOR(drift, 0..4).setDefaultValue(0.5);

vec3 gen(float t) {
  vec3 p = input(t);
  vec3 ahead = input(t + 0.004);
  vec3 dir = (ahead - p).getNormalized();
  vec3 side = dir.getCrossed(vec3(0, 0, 1));
  return p + side * (depth * sindg(360 * (t * waves + drift.t)));
}
` },
    { name: 'Three in one', desc: 'One sweep cut into weighted pieces: a rectangle, a triangle and a circle, each drawn in turn.', code: `// cut_weights shares the sweep out; each piece gets its own phase from 0 to 1.
SLIDER(spread, 0..0.8).setDefaultValue(0.55);
SLIDER(share, 1..6).setDefaultValue(2);
PHASOR(turn, 0..2).setDefaultValue(0.2);

vec3 gen(float t) {
  PhaseCut c = cut_weights(t, share, 1, 1);
  vec3 p;
  if (c.idx == 0) p = rectangle(c.t, 0.7, 0.4);
  else if (c.idx == 1) p = triangle(c.t, 0.3) + vec3(0 - spread, 0, 0);
  else p = circle(c.t) * 0.25 + vec3(spread, 0, 0);
  return p.getRotated(turn.t * 360, vec3(0, 1, 0));
}
` },
    { name: 'Bar pulse', desc: 'A ring that kicks outwards on every beat of the bar, using beatgrid() and update(). Press play to hear it.', code: `// update() runs once per redraw. beatgrid(1, 4) is true as each quarter of a bar goes by.
SLIDER(kick, 0..1).setDefaultValue(0.5);
SLIDER_INT(lobes, 2..16).setDefaultValue(6);
float hit = 0;

void update() {
  if (beatgrid(1, 4)) hit = 1;
  hit *= 0.9;
}

vec3 gen(float t) {
  float r = map(hit, 0, 1, 0.5, 0.5 + 0.45 * kick) + 0.06 * hit * cosdg(360 * lobes * t);
  return circle(t) * r;
}
` }
  ] },
  { cat: 'Camera and planets', items: [
    { name: 'Fly around', desc: 'A camera that flies round and round the layers. Switch it on for several layers at once in Global > Camera, or use it here on one layer.', code: `// A camera that flies around the object, looping for ever.
// Global > Camera runs this same script on the layers you choose, so they all turn together.
slider height(-1, 1, 0.3);      // look down from above (+) or up from below (-)
slider distance(0.5, 6, 2.5);   // how far away the camera flies: near is more dramatic
slider bank(-60, 60, 0);        // tilt the horizon, in degrees
slider axis_y(-1, 1, 1);        // how much of the loop goes round the vertical axis
slider axis_x(-1, 1, 0);        // how much goes over the top and underneath
slider speed(-2, 2, 0.25);      // turns per bar, locked to the tempo

vec3 warp(vec3 p, float u) {
  vec3 at = layerpos();          // the layer's place, so the camera circles the whole group
  float turn = beat / 4 * speed * TAU;
  vec3 q = roty(p + at, turn * axis_y);
  q = rotx(q, turn * axis_x);
  q = rotx(q, height * 1.2);
  q = rot(q, bank * PI / 180);
  float f = distance / max(0.25, distance - q.z);
  return vec3(q.x * f, q.y * f, q.z) - at;
}
` },
    { name: 'Skyscraper sphere', desc: 'Blocks of different sizes rise out of a turning sphere and sink back, like towers on a small planet. Add shapes to the layer (Layer > Added shapes) and the blocks become those shapes; change picks them at random (0) or swaps them in time with the tempo (1 to 8).', code: `// Blocks rise out of the sphere and sink back again, each in its own time.
// With shapes added to the layer (Layer > Added shapes), the blocks become those shapes.
slider radius(0.2, 0.8, 0.45);
slider heights(0, 0.6, 0.2);      // average block height
slider density(1, 28, 18);        // how many blocks
slider block_time(1, 32, 8);      // beats for a block to rise and fall
slider width(0.02, 0.2, 0.06);    // block size across
slider change(0, 8, 0);           // 0: each block picks a shape at random. 1 to 8: shapes swap every 1/16, 1/8, 1/4, 1/2, 1, 2, 4 or 8 beats
slider spin(-1, 1, 0.08);         // sphere turns per bar
slider rings(2, 12, 7);           // lines of latitude on the sphere
float turn = 0;

void frame() { copies = 2 + floor(density); turn = beat / 4 * spin * TAU; }

/* the path round a block: 16 corners, so every edge is drawn */
float corner(float j) {
  if (j < 1) return 0; if (j < 2) return 1; if (j < 3) return 2; if (j < 4) return 3;
  if (j < 5) return 0; if (j < 6) return 4; if (j < 7) return 5; if (j < 8) return 1;
  if (j < 9) return 5; if (j < 10) return 6; if (j < 11) return 2; if (j < 12) return 6;
  if (j < 13) return 7; if (j < 14) return 3; if (j < 15) return 7; return 4;
}
/* corner k of a block: x and z are -1 or 1, y is 0 at the ground and 1 at the roof */
vec3 boxpt(float k) {
  float m = mod(k, 4);
  float x = m == 1 || m == 2 ? 1 : -1;
  float z = m >= 2 ? 1 : -1;
  return vec3(x, k >= 4 ? 1 : 0, z);
}

vec3 point(float t) {
  float u = t / TAU;
  vec3 p = vec3(0, 0, 0);
  if (copy < 0.5) {
    float a = u * rings * TAU, la = (u - 0.5) * PI;
    p = vec3(cos(la) * cos(a), sin(la), cos(la) * sin(a)) * radius;
  } else if (copy < 1.5) {
    float k = floor(u * 3), a = PI / 2 + fract(u * 3) * TAU, m = k * PI / 3;
    p = vec3(cos(a) * cos(m), sin(a), cos(a) * sin(m)) * radius;
  } else {
    float i = copy - 2;
    float ph = beat / block_time + hash(i * 7.31);
    float cyc = floor(ph), f = ph - cyc;
    float grow = smoothstep(0, 0.3, f) * (1 - smoothstep(0.7, 1, f));
    float seed = i * 13.7 + cyc * 3.1;
    float y = hash(seed) * 2 - 1, az = hash(seed + 1.3) * TAU, r = sqrt(max(0, 1 - y * y));
    vec3 n = vec3(r * cos(az), y, r * sin(az));
    vec3 ref = abs(n.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0);
    vec3 a1 = normalize(n.getCrossed(ref));
    vec3 a2 = n.getCrossed(a1);
    float h = heights * (0.3 + 1.4 * hash(seed + 2.7)) * grow;
    float w = width * (0.6 + 0.8 * hash(seed + 4.1));
    float ns = shapes();
    if (ns > 0) {
      float pick = change < 0.5 ? floor(hash(seed + 5.9) * ns) : mod(floor(beat / (0.25 * pow(2, floor(change) - 1))) + i, ns);
      vec3 q = shape(pick + 1, u);
      if (shapegap(pick + 1, u) > 0.5) pen = 0;
      p = n * (radius + (q.y + 0.85) / 1.7 * h) + a1 * (q.x * w * 1.2) + a2 * (q.z * w * 1.2);
    } else {
      float j = u * 15;
      float j0 = floor(j);
      vec3 c0 = boxpt(corner(j0)), c1 = boxpt(corner(min(15, j0 + 1)));
      vec3 c = c0 + (c1 - c0) * (j - j0);
      p = n * (radius * 0.98 + c.y * h) + a1 * (c.x * w) + a2 * (c.z * w);
    }
    if (grow < 0.02) pen = 0;
  }
  return roty(p, turn);
}
` }
  ] },
  { cat: 'Illusions and dance', items: [
    { name: 'Impossible spin', desc: 'Turns an impossible figure and keeps the illusion. Add the figure as added shape 1 and its back view as added shape 2 (the Impossible spin presets do this). As it turns past side-on, the drawing switches to the edges a solid would show from behind.', code: `// An impossible figure that turns but stays impossible.
// Added shape 1: the figure (for example Impossible triangle). Added shape 2: its back view.
// Facing you and from behind the drawing is exact; it lingers there (dwell) and switches sides as it passes edge-on.
slider speed(0, 2, 0.25);    // turns per bar
slider dwell(0, 1, 0.7);     // how long it rests facing you and from behind
slider depth(0, 1, 0.15);    // 0: perfect at every angle. 1: the real, open 3D model shows through
slider spin(-1, 1, 0.06);    // turn in the picture plane, turns per bar
slider tilt(-45, 45, 10);
slider size(0.4, 1.4, 1);
float th = 0, sp = 0;

void frame() {
  float a = fract(beat / 4 * speed);
  th = TAU * (a - dwell * sin(2 * TAU * a) / (2 * TAU));   // slow at the front and back, quick past side-on
  sp = beat / 4 * spin * TAU;
}

vec3 point(float t) {
  float u = t / TAU;
  float k = shapes() > 1 && cos(th) < 0 ? 2 : shapes() > 0 ? 1 : 0;   // from behind: the back view; with nothing added, the layer's own object
  vec3 q = shape(k, u);
  if (shapegap(k, u) > 0.5) pen = 0;
  q.z = q.z * depth * 2.5;
  q = rotx(q, tilt * PI / 180);
  q = roty(q, th);
  q = rot(q, sp);
  float f = 3 / (3 - q.z);
  return vec3(q.x * f, q.y * f, q.z) * size;
}
` },
    { name: 'Dancing stick man', desc: 'A stick man who dances in time. Mix the moves with the sliders: bounce, arm wave, disco, robot, side step, high kick, toprock, and the break moves windmill, headspin and freeze.', code: `// A stick man who dances. Each slider mixes in a move; several together make new ones.
slider tempo(0.25, 4, 1);     // steps per beat
slider size(0.4, 1.2, 0.85);
slider bounce(0, 1, 0.6);
slider arm_wave(0, 1, 0.3);
slider disco(0, 1, 0);
slider robot(0, 1, 0);
slider side_step(0, 1, 0.4);
slider high_kick(0, 1, 0);
slider toprock(0, 1, 0);      // breaking: crossing steps standing up
slider windmill(0, 1, 0);     // breaking: the body turns over and over
slider headspin(0, 1, 0);     // breaking: upside down, spinning on the head
slider freeze(0, 1, 0);       // breaking: a held pose on one hand
vec2 H, N, HC, EL, HL, ER, HR, PL, PR, KL, FL, KR, FR;
float hr = 0.09;

/* angle 0 points straight down; a positive angle swings the limb out to its own side */
vec2 limbL(float a, float l) { return vec2(0 - sin(a), 0 - cos(a)) * l; }
vec2 limbR(float a, float l) { return vec2(sin(a), 0 - cos(a)) * l; }
vec2 place(vec2 p, float ang, float sq, vec2 shift) { vec2 q = rot(p, ang); return vec2(q.x * sq, q.y) + shift; }

void frame() {
  copies = 7;
  float b = beat * tempo;
  float ph = PI * b;                    // one step each beat, left then right
  float s = sin(ph);
  float bob = 1 - abs(sin(PI * b));     // 1 on the beat
  float aL = 0.25, aR = 0.25, eL = 0.15, eR = 0.15;    // arms: out from the body, and elbow bend
  float lL = 0.1, lR = 0.1, kL = 0, kR = 0;            // legs: out from the hip, and knee bend
  float lean = 0, turn = 0, sx = 0, sq = 1;
  kL = kL + bounce * 0.55 * bob; kR = kR + bounce * 0.55 * bob;
  aL = aL + arm_wave * (2.3 + 0.5 * sin(ph * 2)); aR = aR + arm_wave * (2.3 + 0.5 * sin(ph * 2 + PI));
  eL = eL + arm_wave * 0.7 * sin(ph * 2 + 1); eR = eR + arm_wave * 0.7 * sin(ph * 2 + PI + 1);
  float up = step(0.5, fract(b / 2));
  aR = aR + disco * (up > 0.5 ? 2.55 : -0.7); aL = aL + disco * 0.3; eL = eL + disco * 1.3;
  lean = lean + disco * 0.12 * s; sx = sx + disco * 0.07 * s;
  float q = mod(floor(b), 4);
  aL = aL + robot * (q < 2 ? 1.3 : 0.2); eL = eL + robot * (q == 1 || q == 2 ? 1.57 : -1.57);
  aR = aR + robot * (q >= 2 ? 1.3 : 0.2); eR = eR + robot * (q == 0 || q == 3 ? 1.57 : -1.57);
  lL = lL + side_step * 0.5 * max(0, s); lR = lR + side_step * 0.5 * max(0, 0 - s); sx = sx + side_step * 0.1 * s;
  aL = aL + side_step * 0.5 * max(0, 0 - s); aR = aR + side_step * 0.5 * max(0, s);
  float kick = sin(ph / 2);
  lL = lL + high_kick * 1.7 * pow(max(0, kick), 3); lR = lR + high_kick * 1.7 * pow(max(0, 0 - kick), 3);
  aL = aL + high_kick * 1.1; aR = aR + high_kick * 1.1;
  lL = lL - toprock * 0.45 * max(0, s); lR = lR - toprock * 0.45 * max(0, 0 - s);
  aL = aL + toprock * (0.9 + 0.5 * s); aR = aR + toprock * (0.9 - 0.5 * s); eL = eL + toprock * 1.1; eR = eR + toprock * 1.1; lean = lean + toprock * 0.12 * s;
  turn = turn + windmill * TAU * fract(b / 4); lL = lL + windmill * 1.1; lR = lR + windmill * 1.1; aL = aL + windmill * 0.9; aR = aR + windmill * 0.9;
  turn = turn + headspin * PI;
  lL = lL + headspin * (0.7 + 0.4 * sin(ph * 2)); lR = lR + headspin * (0.7 + 0.4 * sin(ph * 2 + PI));
  aL = aL + headspin * 0.7; aR = aR + headspin * 0.7; eL = eL + headspin * 0.4; eR = eR + headspin * 0.4;
  sq = 1 - headspin + headspin * cos(ph);
  turn = turn + freeze * 1.2; aR = aR + freeze * 0.15; eR = eR - freeze * 0.1; aL = aL + freeze * 1.6; eL = eL + freeze * 0.8;
  lL = lL + freeze * 1.3; kL = kL + freeze * 1.4; lR = lR + freeze * 0.4; kR = kR + freeze * 0.8;
  float ang = turn + lean;
  vec2 o = vec2(sx, 0);
  vec2 n0 = vec2(0, 0.46), h0 = vec2(0, 0.46 + hr + 0.03);
  vec2 pl = vec2(0 - 0.06, 0), pr = vec2(0.06, 0);
  vec2 el = n0 + limbL(aL, 0.25), hl = el + limbL(aL + eL, 0.23);
  vec2 er = n0 + limbR(aR, 0.25), hd = er + limbR(aR + eR, 0.23);
  vec2 kl = pl + limbL(lL + kL * 0.5, 0.3), fl = kl + limbL(lL - kL * 0.5, 0.3);
  vec2 kr = pr + limbR(lR + kR * 0.5, 0.3), fr = kr + limbR(lR - kR * 0.5, 0.3);
  H = place(vec2(0, 0), ang, sq, o); N = place(n0, ang, sq, o); HC = place(h0, ang, sq, o);
  EL = place(el, ang, sq, o); HL = place(hl, ang, sq, o); ER = place(er, ang, sq, o); HR = place(hd, ang, sq, o);
  PL = place(pl, ang, sq, o); PR = place(pr, ang, sq, o); KL = place(kl, ang, sq, o); FL = place(fl, ang, sq, o); KR = place(kr, ang, sq, o); FR = place(fr, ang, sq, o);
  /* stand on the floor: whatever is lowest (feet, hands or head) touches it */
  float low = min(FL.y, FR.y, HL.y, HR.y, HC.y - hr, KL.y, KR.y);
  vec2 lift = vec2(0, 0 - 0.9 - low);
  H = H + lift; N = N + lift; HC = HC + lift; EL = EL + lift; HL = HL + lift; ER = ER + lift; HR = HR + lift;
  PL = PL + lift; PR = PR + lift; KL = KL + lift; FL = FL + lift; KR = KR + lift; FR = FR + lift;
}

vec2 bend(vec2 a, vec2 b, vec2 c, float u) { return u < 0.5 ? a + (b - a) * (u * 2) : b + (c - b) * (u * 2 - 1); }

vec2 point(float t) {
  float u = tri(t / TAU);   /* out along the limb and back, so there are no jumps */
  vec2 p = vec2(0, 0);
  if (copy < 0.5) p = HC + vec2(cos(t), sin(t)) * hr;
  else if (copy < 1.5) p = bend(PL, H, N, u);
  else if (copy < 2.5) p = bend(N, EL, HL, u);
  else if (copy < 3.5) p = bend(N, ER, HR, u);
  else if (copy < 4.5) p = bend(PR, KR, FR, u);
  else if (copy < 5.5) p = bend(PL, KL, FL, u);
  else p = vec2((u * 2 - 1) * 0.8, 0 - 0.92);
  return p * size;
}
` }
  ] },
  { cat: 'Function plots', items: [
    { name: 'Function plotter', desc: 'Axes with arrowheads and a pen that writes a curve on, then changes it into the next: line, rise, wave, damped wave, decay, peak. Corner or crossed axes.', code: `// A pen writes a curve on to a pair of axes, then the curve changes into the next one.
slider shape(0, 6, 6);          // 0 line, 1 rise, 2 wave, 3 damped wave, 4 decay, 5 peak, 6 one after another
slider change_bars(1, 8, 2);    // with shape 6: bars for each curve
slider write(0, 1, 1);          // 1: the pen writes each curve on from the left
slider crossed(0, 1, 0);        // 0: corner axes, 1: crossed axes
slider size(0.4, 1.2, 0.85);
float kind = 0;
float before = 0;
float blend_in = 1;
float prog = 1;
/* the axes, drawn as one path: corner axes (0) or crossed axes (1), each arm ending in an arrowhead */
vec2 axis(float u, float crossed) {
  float k = u * 12;
  float i = floor(k);
  float f = k - i;
  vec2 a = vec2(0, 0);
  vec2 b = vec2(0, 0);
  float lo = crossed > 0.5 ? -1 : 0;
  if (i < 1) { a = vec2(0, lo); b = vec2(0, 1.05); }
  else if (i < 2) { a = vec2(0, 1.05); b = vec2(0 - 0.035, 0.97); }
  else if (i < 3) { a = vec2(0 - 0.035, 0.97); b = vec2(0, 1.05); }
  else if (i < 4) { a = vec2(0, 1.05); b = vec2(0.035, 0.97); }
  else if (i < 5) { a = vec2(0.035, 0.97); b = vec2(0, 1.05); }
  else if (i < 6) { a = vec2(0, 1.05); b = vec2(0, lo); }
  else if (i < 7) { a = vec2(0, lo); b = vec2(0, 0); }
  else if (i < 8) { a = vec2(lo, 0); b = vec2(1.05, 0); }
  else if (i < 9) { a = vec2(1.05, 0); b = vec2(0.97, 0.035); }
  else if (i < 10) { a = vec2(0.97, 0.035); b = vec2(1.05, 0); }
  else if (i < 11) { a = vec2(1.05, 0); b = vec2(0.97, 0 - 0.035); }
  else { a = vec2(0.97, 0 - 0.035); b = vec2(1.05, 0); }
  if (i > 6.5 && i < 7.5) { a = vec2(0, 0); b = vec2(lo, 0); f = 1 - f; }
  return a + (b - a) * f;
}
/* from graph units (x and y from 0 to 1, or -1 to 1 when crossed) to the screen */
vec2 place(vec2 g, float crossed, float size) {
  if (crossed > 0.5) return vec2(g.x * 0.85, g.y * 0.8) * size;
  return vec2(g.x * 1.5 - 0.75, g.y * 1.25 - 0.6) * size;
}

void frame() {
  copies = 3;
  float b = beat / 4 / floor(change_bars);
  if (shape > 5.5) {
    kind = mod(floor(b), 6);
    before = mod(floor(b) + 5, 6);
    blend_in = smoothstep(0, 0.2, fract(b));
    prog = write > 0.5 ? smoothstep(0, 0.55, fract(b)) : 1;
  } else {
    kind = floor(shape);
    before = kind;
    blend_in = 1;
    prog = write > 0.5 ? smoothstep(0, 0.7, fract(beat / 4)) : 1;
  }
}
/* the six curves; x runs from 0 to 1 on corner axes, from -1 to 1 on crossed axes */
float curve(float k, float x, float c) {
  float ax = abs(x);
  if (c > 0.5) {
    if (k < 0.5) return 0.55 * x;
    if (k < 1.5) return 0.8 * (exp(3 * x) - exp(-3 * x)) / (exp(3 * x) + exp(-3 * x));
    if (k < 2.5) return 0.35 * sin(9 * x) + 0.15 * sin(23 * x);
    if (k < 3.5) return 0.85 * exp(-3 * ax) * cos(16 * x);
    if (k < 4.5) return 0.9 * exp(-5 * ax);
    return 0.9 / (1 + (x / 0.07) * (x / 0.07));
  }
  if (k < 0.5) return 0.15 + 0.55 * x;
  if (k < 1.5) return 0.8 * (1 - exp(-4 * x));
  if (k < 2.5) return 0.5 - 0.2 * x + 0.1 * sin(16 * x);
  if (k < 3.5) return 0.4 + 0.4 * exp(-3 * x) * cos(17 * x);
  if (k < 4.5) return 0.05 + 0.85 * exp(-6 * x);
  return 0.06 + 0.85 / (1 + ((x - 0.3) / 0.045) * ((x - 0.3) / 0.045));
}
float lo() { return crossed > 0.5 ? -1 : 0; }
vec2 point(float t) {
  float u = t / TAU;
  if (copy < 0.5) return place(axis(u, crossed), crossed, size);
  float x0 = lo();
  float xe = x0 + (1 - x0) * prog;
  if (copy < 1.5) {
    float x = x0 + (xe - x0) * u;
    float y = mix(curve(before, x, crossed), curve(kind, x, crossed), blend_in);
    if (y > 1.1 || y < -1.1) { pen = 0; }
    return place(vec2(x, y), crossed, size);
  }
  /* the pen: a small bright ring at the tip while it writes */
  if (prog > 0.995) { pen = 0; }
  float y = mix(curve(before, xe, crossed), curve(kind, xe, crossed), blend_in);
  return place(vec2(xe, y), crossed, size) + vec2(cos(t), sin(t)) * 0.018;
}
` },
    { name: 'Damped wave plot', desc: 'A plucked wave that rings and dies away on corner axes, re-plucked every few beats.', code: `// A plucked, decaying wave on corner axes. Each pluck rings and dies away; the wave keeps travelling.
slider cycles(1, 12, 5);        // waves across the axes
slider damping(0, 8, 3);        // how fast it dies away to the right
slider pluck_beats(1, 16, 4);   // beats between plucks
slider ring(0.5, 8, 2.5);       // how fast each pluck fades
slider travel(-2, 2, 0.5);      // how fast the wave moves, per beat
slider size(0.4, 1.2, 0.85);
float amp = 0.4;
float ph = 0;
/* the axes, drawn as one path: corner axes (0) or crossed axes (1), each arm ending in an arrowhead */
vec2 axis(float u, float crossed) {
  float k = u * 12;
  float i = floor(k);
  float f = k - i;
  vec2 a = vec2(0, 0);
  vec2 b = vec2(0, 0);
  float lo = crossed > 0.5 ? -1 : 0;
  if (i < 1) { a = vec2(0, lo); b = vec2(0, 1.05); }
  else if (i < 2) { a = vec2(0, 1.05); b = vec2(0 - 0.035, 0.97); }
  else if (i < 3) { a = vec2(0 - 0.035, 0.97); b = vec2(0, 1.05); }
  else if (i < 4) { a = vec2(0, 1.05); b = vec2(0.035, 0.97); }
  else if (i < 5) { a = vec2(0.035, 0.97); b = vec2(0, 1.05); }
  else if (i < 6) { a = vec2(0, 1.05); b = vec2(0, lo); }
  else if (i < 7) { a = vec2(0, lo); b = vec2(0, 0); }
  else if (i < 8) { a = vec2(lo, 0); b = vec2(1.05, 0); }
  else if (i < 9) { a = vec2(1.05, 0); b = vec2(0.97, 0.035); }
  else if (i < 10) { a = vec2(0.97, 0.035); b = vec2(1.05, 0); }
  else if (i < 11) { a = vec2(1.05, 0); b = vec2(0.97, 0 - 0.035); }
  else { a = vec2(0.97, 0 - 0.035); b = vec2(1.05, 0); }
  if (i > 6.5 && i < 7.5) { a = vec2(0, 0); b = vec2(lo, 0); f = 1 - f; }
  return a + (b - a) * f;
}
/* from graph units (x and y from 0 to 1, or -1 to 1 when crossed) to the screen */
vec2 place(vec2 g, float crossed, float size) {
  if (crossed > 0.5) return vec2(g.x * 0.85, g.y * 0.8) * size;
  return vec2(g.x * 1.5 - 0.75, g.y * 1.25 - 0.6) * size;
}

void frame() {
  copies = 2;
  float since = mod(beat, floor(pluck_beats));
  amp = 0.08 + 0.34 * exp(0 - ring * since / floor(pluck_beats));
  ph = beat * travel * TAU;
}
vec2 point(float t) {
  float u = t / TAU;
  if (copy < 0.5) return place(axis(u, 0), 0, size);
  float y = 0.45 + amp * exp(0 - damping * u) * cos(TAU * cycles * u - ph);
  return place(vec2(u, y), 0, size);
}
` },
    { name: 'Resonance peak', desc: 'A sharp peak on crossed axes whose width breathes with the bar and whose height kicks on the beat.', code: `// A sharp resonance peak on crossed axes. Its width breathes with the beat and it leans from side to side.
slider width(0.02, 0.4, 0.08);
slider breathe(0, 1, 0.6);      // how much the width swells each bar
slider drift(0, 0.6, 0.25);     // how far the peak leans
slider kick(0, 1, 0.5);         // a jump in height on every beat
slider twin(0, 1, 0);           // a second, smaller peak
slider size(0.4, 1.2, 0.85);
float w = 0.08;
float c = 0;
float hgt = 0.9;
/* the axes, drawn as one path: corner axes (0) or crossed axes (1), each arm ending in an arrowhead */
vec2 axis(float u, float crossed) {
  float k = u * 12;
  float i = floor(k);
  float f = k - i;
  vec2 a = vec2(0, 0);
  vec2 b = vec2(0, 0);
  float lo = crossed > 0.5 ? -1 : 0;
  if (i < 1) { a = vec2(0, lo); b = vec2(0, 1.05); }
  else if (i < 2) { a = vec2(0, 1.05); b = vec2(0 - 0.035, 0.97); }
  else if (i < 3) { a = vec2(0 - 0.035, 0.97); b = vec2(0, 1.05); }
  else if (i < 4) { a = vec2(0, 1.05); b = vec2(0.035, 0.97); }
  else if (i < 5) { a = vec2(0.035, 0.97); b = vec2(0, 1.05); }
  else if (i < 6) { a = vec2(0, 1.05); b = vec2(0, lo); }
  else if (i < 7) { a = vec2(0, lo); b = vec2(0, 0); }
  else if (i < 8) { a = vec2(lo, 0); b = vec2(1.05, 0); }
  else if (i < 9) { a = vec2(1.05, 0); b = vec2(0.97, 0.035); }
  else if (i < 10) { a = vec2(0.97, 0.035); b = vec2(1.05, 0); }
  else if (i < 11) { a = vec2(1.05, 0); b = vec2(0.97, 0 - 0.035); }
  else { a = vec2(0.97, 0 - 0.035); b = vec2(1.05, 0); }
  if (i > 6.5 && i < 7.5) { a = vec2(0, 0); b = vec2(lo, 0); f = 1 - f; }
  return a + (b - a) * f;
}
/* from graph units (x and y from 0 to 1, or -1 to 1 when crossed) to the screen */
vec2 place(vec2 g, float crossed, float size) {
  if (crossed > 0.5) return vec2(g.x * 0.85, g.y * 0.8) * size;
  return vec2(g.x * 1.5 - 0.75, g.y * 1.25 - 0.6) * size;
}

void frame() {
  copies = 2;
  w = width * (1 + breathe * (0.5 + 0.5 * sin(beat / 4 * TAU)));
  c = drift * sin(beat / 16 * TAU);
  hgt = 0.75 + 0.2 * kick * exp(-6 * fract(beat));
}
float lor(float x, float at, float wd) { float d = (x - at) / wd; return 1 / (1 + d * d); }
vec2 point(float t) {
  float u = t / TAU;
  if (copy < 0.5) return place(axis(u, 1), 1, size);
  float x = u * 2 - 1;
  float y = hgt * lor(x, c, w) + twin * 0.45 * lor(x, 0 - c * 1.6 - 0.35, w * 1.8) + 0.03;
  return place(vec2(x, y), 1, size);
}
` },
    { name: 'Wave on axes', desc: 'A sine wave on crossed axes that steps to new frequencies on the beat, slides above and below the axis, and can zoom past the frame.', code: `// A sine wave on crossed axes. Every few beats it steps to a new frequency; it slides above and below the axis,
// and zoom pushes it out past the frame.
slider steps(1, 16, 4);         // beats between frequency steps
slider base(0.5, 4, 1.5);       // the lowest frequency, in waves across
slider amp(0.05, 0.9, 0.4);
slider slide(0, 0.8, 0.45);     // how far it slides up and down (once every 4 bars)
slider zoom(1, 4, 1);           // above 1 the wave grows past the frame
slider speed(-2, 2, 0.25);      // how fast it runs, per beat
slider size(0.4, 1.2, 0.85);
float f = 1;
float off = 0;
float ph = 0;
/* the axes, drawn as one path: corner axes (0) or crossed axes (1), each arm ending in an arrowhead */
vec2 axis(float u, float crossed) {
  float k = u * 12;
  float i = floor(k);
  float f = k - i;
  vec2 a = vec2(0, 0);
  vec2 b = vec2(0, 0);
  float lo = crossed > 0.5 ? -1 : 0;
  if (i < 1) { a = vec2(0, lo); b = vec2(0, 1.05); }
  else if (i < 2) { a = vec2(0, 1.05); b = vec2(0 - 0.035, 0.97); }
  else if (i < 3) { a = vec2(0 - 0.035, 0.97); b = vec2(0, 1.05); }
  else if (i < 4) { a = vec2(0, 1.05); b = vec2(0.035, 0.97); }
  else if (i < 5) { a = vec2(0.035, 0.97); b = vec2(0, 1.05); }
  else if (i < 6) { a = vec2(0, 1.05); b = vec2(0, lo); }
  else if (i < 7) { a = vec2(0, lo); b = vec2(0, 0); }
  else if (i < 8) { a = vec2(lo, 0); b = vec2(1.05, 0); }
  else if (i < 9) { a = vec2(1.05, 0); b = vec2(0.97, 0.035); }
  else if (i < 10) { a = vec2(0.97, 0.035); b = vec2(1.05, 0); }
  else if (i < 11) { a = vec2(1.05, 0); b = vec2(0.97, 0 - 0.035); }
  else { a = vec2(0.97, 0 - 0.035); b = vec2(1.05, 0); }
  if (i > 6.5 && i < 7.5) { a = vec2(0, 0); b = vec2(lo, 0); f = 1 - f; }
  return a + (b - a) * f;
}
/* from graph units (x and y from 0 to 1, or -1 to 1 when crossed) to the screen */
vec2 place(vec2 g, float crossed, float size) {
  if (crossed > 0.5) return vec2(g.x * 0.85, g.y * 0.8) * size;
  return vec2(g.x * 1.5 - 0.75, g.y * 1.25 - 0.6) * size;
}

void frame() {
  copies = 2;
  float k = mod(floor(beat / floor(steps)), 5);
  f = base * (k < 0.5 ? 1 : k < 1.5 ? 2 : k < 2.5 ? 3 : k < 3.5 ? 5 : 8);
  off = 0 - slide * sin(beat / 16 * TAU);
  ph = beat * speed * TAU;
}
vec2 point(float t) {
  float u = t / TAU;
  if (copy < 0.5) return place(axis(u, 1), 1, size);
  float x = u * 2 - 1;
  float y = (off + amp * sin(PI * f * x + ph)) * zoom;
  if (y > 1.15 || y < -1.15) { pen = 0; }
  return place(vec2(x, y), 1, size);
}
` },
    { name: 'Axes in space', desc: 'Three axes with arrowheads and a wave or helix along X, turning in 3D.', code: `// Three axes in space, each with an arrowhead, and a wave winding along the X axis. The whole frame turns
// slowly, so the flat graph opens out into 3D and closes again.
slider turn(-1, 1, 0.12);       // turns per bar
slider tilt(-60, 60, 20);
slider coil(0, 1, 0.6);         // 0: a flat wave; 1: a full helix around the axis
slider waves(1, 8, 3);
slider speed(-2, 2, 0.5);
slider size(0.4, 1.2, 0.8);
float a = 0;
float ph = 0;
void frame() { copies = 4; a = beat / 4 * turn * TAU; ph = beat * speed * TAU; }
vec3 arm(float u, vec3 dir, vec3 side) {
  /* out along the axis, round the arrowhead, back to the centre */
  float k = u * 6;
  vec3 b1 = dir * 0.9 + side * 0.04;
  vec3 b2 = dir * 0.9 - side * 0.04;
  if (k < 2) return dir * (k * 0.5);
  if (k < 3) return dir + (b1 - dir) * (k - 2);
  if (k < 4) return b1 + (b2 - b1) * (k - 3);
  if (k < 5) return b2 + (dir - b2) * (k - 4);
  return dir * (1 - (k - 5));
}
vec2 point(float t) {
  float u = t / TAU;
  vec3 p = vec3(0, 0, 0);
  if (copy < 0.5) p = arm(u, vec3(1, 0, 0), vec3(0, 1, 0));
  else if (copy < 1.5) p = arm(u, vec3(0, 1, 0), vec3(1, 0, 0));
  else if (copy < 2.5) p = arm(u, vec3(0, 0, 1), vec3(0, 1, 0));
  else {
    float x = u * 0.95;
    float w = TAU * waves * x - ph;
    p = vec3(x, 0.35 * sin(w), 0.35 * coil * cos(w));
  }
  p = p - vec3(0.25, 0.2, 0.25);
  vec3 q = rotx(roty(p, a), tilt * PI / 180);
  float k = 2.4 / (2.4 - q.z);
  return vec2(q.x * k, q.y * k) * size * 1.3;
}
` }
  ] },
  { cat: 'Infinite zooms and waves', items: [
    { name: 'Droste spiral', desc: 'An endless zoom into rings of polygons, each turned a little more, joined by spiral arms.', code: `// An endless zoom into a spiral of polygons. Each ring is smaller and turned a little more than the one outside it;
// as the zoom runs, rings grow out of the centre for ever. The spiral arms join their corners.
slider rings(4, 16, 10);
slider sides(3, 8, 5);
slider ratio(0.5, 0.92, 0.78);  // the size of each ring compared with the one outside it
slider twist(-60, 60, 18);      // degrees each ring turns
slider speed(-2, 2, 0.5);       // rings per beat; negative zooms out
slider arms(0, 1, 1);           // 1: draw the spiral arms
float ph = 0;
float n = 10;
void frame() { n = floor(rings); copies = n + (arms > 0.5 ? 1 : 0); ph = fract(beat * speed); }
vec2 ringpt(float k, float a) {
  /* ring k (0 outermost) at angle a, on a polygon */
  float s = pow(ratio, k - ph) * 1.25;
  float m = floor(sides);
  float tw = twist * PI / 180 * (k - ph);
  float seg = TAU / m;
  float j = floor(a / seg);
  float f = a / seg - j;
  vec2 p0 = vec2(cos(j * seg), sin(j * seg));
  vec2 p1 = vec2(cos((j + 1) * seg), sin((j + 1) * seg));
  return rot(p0 + (p1 - p0) * f, tw + PI / 2) * s;
}
vec2 point(float t) {
  if (copy < n - 0.5) {
    vec2 p = ringpt(copy, t);
    if (abs(p.x) > 1.1 || abs(p.y) > 1.1) { pen = 0; }
    return p;
  }
  /* the arms: from the outside in along each corner, then a jump to the next arm */
  float m = floor(sides);
  float u = t / TAU * m;
  float which = floor(u);
  float f = u - which;
  if (f > 0.97) { pen = 0; }
  vec2 p = ringpt(f * (n - 1), which * TAU / m);
  if (abs(p.x) > 1.1 || abs(p.y) > 1.1) { pen = 0; }
  return p;
}
` },
    { name: 'Wave tunnel', desc: 'Wavy rings fly out of the distance toward you without end, winding like a snake.', code: `// Rings with waves running round them fly out of the distance toward you, winding like a snake, without end.
slider rings(4, 20, 12);
slider speed(-2, 2, 0.5);       // rings per beat; negative flies backwards
slider lobes(0, 12, 5);         // waves round each ring
slider depth(0, 0.4, 0.15);     // how deep the waves are
slider spin(-1, 1, 0.2);        // how fast the waves turn round, per beat
slider snake(0, 0.6, 0.25);     // how far the tunnel winds
float n = 12;
float ph = 0;
void frame() { n = floor(rings); copies = n; ph = beat * speed; }
vec2 point(float t) {
  float d = fract((copy + fract(ph)) / n);
  float id = copy - floor(ph);
  float s = 0.04 * pow(40, d);
  float r = 1 + depth * sin(lobes * t + beat * spin * TAU + id * 0.9);
  vec2 bend = vec2(sin(id * 0.45 + beat * 0.25), cos(id * 0.35 + beat * 0.2)) * snake * (1 - d);
  vec2 p = vec2(cos(t), sin(t)) * r * s + bend;
  if (s > 1.6) { pen = 0; }
  return p;
}
` },
    { name: 'Endless ocean', desc: 'Rows of waves roll toward you for ever; nearer waves hide the rows behind them.', code: `// Rows of waves roll toward you without end. Nearer waves hide the rows behind them, so crests rise
// in front of the troughs beyond.
slider rows(4, 18, 12);
slider speed(-2, 2, 0.6);       // rows per beat toward you
slider swell(0, 1, 0.6);        // wave height
slider chop(0, 1, 0.35);        // small fast waves on top
slider wind(-2, 2, 0.5);        // how fast the waves run sideways
slider height(0.3, 2, 1);       // how high above the water you are
float n = 12;
float trip = 0;
void frame() { n = floor(rows); copies = n; trip = beat * speed; }
float wave(float xw, float zw) {
  return swell * 0.35 * (sin(0.9 * xw + 1.1 * zw + time * wind) + 0.6 * sin(0.4 * xw - 0.8 * zw + time * wind * 0.6))
       + chop * 0.08 * sin(3.3 * xw + 2.7 * zw - time * wind * 2.2);
}
/* screen height of row k at u: rows are 1 apart in depth, nearest first */
float rowy(float k, float u) {
  float z = k + 1 - fract(trip) + 0.4;
  float zw = z + floor(trip);
  float xw = (u * 2 - 1) * 1.2 * z;
  return 0.6 + (wave(xw, zw) - height) * 1.3 / z;
}
vec2 point(float t) {
  float u = t / TAU;
  float y = rowy(copy, u);
  /* hidden behind any nearer row that rises above it here */
  for (int j = 0; j < copy; j++) { if (rowy(j, u) >= y) { pen = 0; } }
  if (y < -1.05) { pen = 0; }
  return vec2((u * 2 - 1) * 1.2, y);
}
` },
    { name: 'Standing waves', desc: 'Two waves run through each other from opposite sides; below them their sum stands still and pumps.', code: `// Two waves run through each other from opposite sides, endlessly; below them is their sum, a standing wave
// whose nodes stay still while the loops between them pump in time with the beat.
slider waves(1, 8, 3);          // waves across the screen
slider speed(0, 2, 0.5);        // how fast each wave runs, per beat
slider amp(0.05, 0.3, 0.16);
slider stack(0, 1, 1);          // 1: three rows; 0: all three drawn on top of each other
float ph = 0;
void frame() { copies = 3; ph = beat * speed * TAU; }
vec2 point(float t) {
  float u = t / TAU;
  float x = u * 2 - 1;
  float k = PI * waves * x;
  float a = amp * sin(k - ph);
  float b = amp * sin(k + ph);
  float row = stack > 0.5 ? 0.6 : 0;
  if (copy < 0.5) return vec2(x, row + a);
  if (copy < 1.5) return vec2(x, b);
  return vec2(x, 0 - row + a + b);
}
` }
  ] },
  { cat: 'Hidden objects', items: [
    { name: 'Peekaboo hill', desc: 'The object rises from behind a rolling hill and sinks back every few bars. The hill hides it.', code: `// The object rises from behind a rolling hill, waits, and sinks back, once every few bars.
// The hill hides whatever is behind it. Works on any object.
slider bars(1, 8, 2);           // bars for one rise and fall
slider hill(0, 0.4, 0.12);      // how hilly the horizon is
slider roll(-2, 2, 0.3);        // how fast the hills roll by
slider ground(-0.8, 0.2, -0.35);
slider size(0.2, 1, 0.5);
float lift = 0;
void frame() {
  copies = 2;
  float c = fract(beat / 4 / floor(bars));
  lift = smoothstep(0, 0.35, c) * (1 - smoothstep(0.65, 1, c));
}
float horizon(float x) { return ground + hill * (sin(2.3 * x + time * roll) * 0.7 + sin(5.1 * x - time * roll * 0.7) * 0.3); }
vec3 warp(vec3 p, float u) {
  if (copy > 0.5) { float x = u * 2.2 - 1.1; return vec3(x, horizon(x), 0); }
  float y0 = ground - size * 1.1 + lift * (size * 1.1 + 0.15 - ground * 0);
  vec3 q = vec3(p.x * size, p.y * size + y0 + size * 0.5, p.z * size);
  if (q.y < horizon(q.x)) { pen = 0; }
  return q;
}
` },
    { name: 'Behind bars', desc: 'The object slides back and forth behind upright bars, in time; the bars hide the parts behind them.', code: `// The object slides from side to side behind a row of upright bars, in time with the beat.
// The bars hide the parts behind them.
slider bars(2, 12, 6);
slider thick(0.05, 0.8, 0.35);  // how much of each gap the bars cover
slider glide_bars(1, 8, 2);     // bars for one crossing there and back
slider reach(0, 1, 0.6);        // how far it travels
slider size(0.2, 1, 0.6);
float x0 = 0;
void frame() { copies = 2; x0 = reach * sin(beat / 4 / floor(glide_bars) * TAU); }
float barx(float i) { return (i + 0.5) / floor(bars) * 2 - 1; }
vec3 warp(vec3 p, float u) {
  float n = floor(bars);
  float w = thick / n;
  if (copy > 0.5) {
    /* each bar: up its left edge and down its right edge; the pen lifts between bars */
    float k = u * n * 2;
    float s = floor(k);
    float v = k - s;
    float i = floor(s / 2);
    float x = barx(i) + (mod(s, 2) < 0.5 ? 0 - w : w);
    if (v < 0.03 || v > 0.97) { pen = 0; }
    return vec3(x, (mod(s, 2) < 0.5 ? v : 1 - v) * 1.9 - 0.95, 0);
  }
  vec3 q = vec3(p.x * size + x0, p.y * size, p.z * size);
  float g = (q.x + 1) / 2 * n;
  float d = abs(fract(g) - 0.5) * 2 / n;
  if (d < w) { pen = 0; }
  return q;
}
` },
    { name: 'Eclipse', desc: 'A disc crosses in front of the object and hides it as it passes, with its edge drawn.', code: `// A dark disc crosses in front of the object and hides it as it goes, like an eclipse. Its edge is drawn.
slider radius(0.1, 0.9, 0.45);
slider pass_bars(1, 16, 4);     // bars for one crossing
slider angle(0, 360, 20);       // the direction it travels
slider rim(0, 1, 1);            // 1: draw the edge of the disc
slider size(0.3, 1.2, 0.8);
float cx = 0;
float cy = 0;
void frame() {
  copies = rim > 0.5 ? 2 : 1;
  float s = (fract(beat / 4 / floor(pass_bars)) * 2 - 1) * (1.2 + radius);
  float a = angle * PI / 180;
  cx = cos(a) * s;
  cy = sin(a) * s;
}
vec3 warp(vec3 p, float u) {
  if (copy > 0.5) { float a = u * TAU; return vec3(cx + radius * cos(a), cy + radius * sin(a), 0); }
  vec3 q = p * size;
  float dx = q.x - cx;
  float dy = q.y - cy;
  if (dx * dx + dy * dy < radius * radius) { pen = 0; }
  return q;
}
` }
  ] },
  { cat: 'Drum shapes', items: [
    { name: 'Kick bloom', desc: 'A round kick drum: a circle with soft lobes. Punch adds the lobes, which add harmonics to the thump. Pair with Pitch drop in the Layer tab.', code: `// Kick bloom: a kick drum as a shape. A circle is a pure low tone; the lobes add the punch.
// Set the layer's Pitch drop (Layer tab) for the thump, and Decay for the length.
slider punch(0, 1, 0.3);       // how deep the lobes are
slider lobes(2, 8, 3);         // number of lobes
slider squash(0.4, 1, 1);      // flattens it into an oval
slider turn(0, 360, 0);        // turns the bloom
vec2 point(float t) {
  float r = 1 + punch * 0.3 * cos(floor(lobes + 0.5) * t);
  float a = t + turn / 180 * PI;
  return vec2(r * cos(a), r * sin(a) * squash) / (1 + punch * 0.3);
}
` },
    { name: 'Kick seed', desc: 'A seed-shaped kick: fat at one end, pointed at the other, which gives a warm second harmonic.', code: `// Kick seed: fat at one end and pointed at the other, which adds a warm octave to the kick.
slider weight(0, 1, 0.5);      // how pointed the seed is
slider lean(-1, 1, 0);         // tips it sideways
vec2 point(float t) {
  float c = cos(t);
  float s = sin(t);
  float y = c;
  float x = s * (1 - weight * 0.5 * (1 + c));
  return vec2(x + lean * 0.3 * (1 - c * c), y) * 0.95;
}
` },
    { name: 'Sub orbit', desc: 'A sub-bass kick: a figure of eight whose second loop sounds an octave up, for 808-style booms.', code: `// Sub orbit: a figure of eight. Left and right sound the low note, up and down an octave above it,
// so it booms like an 808. Morph turns it from a circle into the eight.
slider morph(0, 1, 0.7);       // 0 a circle, 1 the full eight
slider tilt(-1, 1, 0);         // leans the eight
vec2 point(float t) {
  float x = sin(t);
  float y = cos(t) * (1 - morph) + sin(2 * t) * morph;
  return vec2(x + tilt * 0.4 * y, y);
}
` },
    { name: 'Thump flower', desc: 'A petal kick: a rose of a few broad petals, a rounder punch than Kick bloom.', code: `// Thump flower: a rose with a few broad petals.
slider petals(1, 6, 2);        // petals (each adds a brighter harmonic)
slider open(0, 1, 0.5);        // how far the petals open from the centre
vec2 point(float t) {
  float k = floor(petals + 0.5);
  float r = (1 - open) * 0.5 + open * abs(cos(k * t * 0.5));
  return vec2(r * cos(t), r * sin(t)) * (1 / (0.5 + 0.5 * open)) * 0.9;
}
` },
    { name: 'Snare burst', desc: 'A snare body: a starburst of spikes. The spikes give the crack; rattle shakes their lengths on every frame for grit.', code: `// Snare burst: a starburst. Spikes are bright harmonics; rattle shakes the spike lengths every frame.
// For the snare's hiss, put Noise cloud on another layer and play both on the same beats.
slider spikes(5, 31, 13);      // number of spikes
slider sharp(0, 1, 0.6);       // spike length
slider rattle(0, 1, 0.4);      // shakes the spikes
slider body(0.2, 1, 0.55);     // size of the round body
float seed = 0;
void frame() { seed = floor(time * 30); }
vec2 point(float t) {
  float n = floor(spikes + 0.5);
  float u = t / TAU * n;
  float k = floor(u);
  float f = u - k;
  float tip = 1 - abs(f * 2 - 1);
  float len = sharp * (1 - rattle * hash(k + seed * 37));
  float r = body + (1 - body) * len * pow(tip, 3);
  return vec2(r * cos(t), r * sin(t));
}
` },
    { name: 'Noise cloud', desc: 'A cloud of random points that changes every frame. Played at a low frequency (Follow keyboard off) it sounds as noise: the hiss of a snare, a hi-hat or a clap.', code: `// Noise cloud: random points, new ones every frame. Play it at a low frequency (5 to 30 Hz) with plenty of points
// and Follow keyboard off, and it sounds as noise: higher frequency or more points sound brighter.
slider spread(0.1, 1, 0.9);    // size of the cloud
slider roundness(0, 1, 1);     // 1 a round cloud, 0 a square one
slider rate(1, 60, 30);        // new clouds per second
slider ring(0, 1, 0);          // pushes the points out to a ring
float seed = 0;
void frame() { seed = floor(time * rate); }
vec2 point(float t) {
  float i = floor(t / TAU * 4096);
  float a = hash(i + seed * 4099) * TAU;
  float r = mix(hash(i * 1.37 + seed * 811), 1, ring);
  float x = hash(i * 2.11 + seed * 97) * 2 - 1;
  float y = hash(i * 3.07 + seed * 53) * 2 - 1;
  float q = sqrt(r);
  return vec2(mix(x, cos(a) * q, roundness), mix(y, sin(a) * q, roundness)) * spread;
}
` },
    { name: 'Rim tick', desc: 'A rim shot or woodblock: a rounded square. Square corners sound hard and bright, rounded ones softer.', code: `// Rim tick: a rounded square. Square corners sound hard and bright; round them off for a woodblock.
slider corner(0, 1, 0.25);     // 0 sharp corners, 1 a circle
slider stretch(0.4, 1, 0.8);   // makes it a slab
vec2 point(float t) {
  float e = 0.15 + corner * 0.85;
  float c = cos(t);
  float s = sin(t);
  float x = pow(abs(c), e);
  float y = pow(abs(s), e);
  if (c < 0) x = 0 - x;
  if (s < 0) y = 0 - y;
  return vec2(x, y * stretch);
}
` },
    { name: 'Clap shards', desc: 'Three broken arcs, like hands meeting: a buzzy clap body. Play with Noise cloud for a full clap.', code: `// Clap shards: three broken arcs. The gaps are blanked, so it buzzes rather than hums.
slider gap(0, 0.6, 0.25);      // size of the breaks
slider shards(2, 6, 3);        // number of arcs
slider wobble(0, 1, 0.3);      // the arcs jostle on every frame
float seed = 0;
void frame() { seed = floor(time * 24); }
vec2 point(float t) {
  float n = floor(shards + 0.5);
  float u = t / TAU * n;
  float k = floor(u);
  float f = u - k;
  if (f < gap * 0.5 || f > 1 - gap * 0.5) pen = 0;
  float a = (k + f) / n * TAU;
  float r = 0.75 + 0.25 * sin(f * PI) + wobble * 0.15 * (hash(k + seed * 13) - 0.5);
  return vec2(r * cos(a * 1.5), r * sin(a)) * 0.95;
}
` },
    { name: 'Tom drum', desc: 'A drumhead seen from above: a rim and an inner ring traced in one pass, for toms and congas.', code: `// Tom drum: a drumhead with its rim and an inner ring, traced in one stroke.
// The inner ring goes round twice, so it adds a bright octave over the tom's note.
slider inner(0.2, 0.9, 0.55);  // size of the inner ring
slider skin(0, 1, 0.5);        // how much of the stroke is the inner ring
slider tension(-1, 1, 0);      // tilts the head
vec2 point(float t) {
  float u = t / TAU;
  vec2 p = vec2(0, 0);
  if (u < 1 - skin * 0.5) { float a = u / (1 - skin * 0.5) * TAU; p = vec2(cos(a), sin(a)); }
  else { float a = (u - 1 + skin * 0.5) / (skin * 0.5) * TAU * 2; p = vec2(cos(a), sin(a)) * inner; }
  return vec2(p.x, p.y * (1 - abs(tension) * 0.5) + tension * 0.2 * p.x);
}
` }
  ] },
  { cat: 'Fractals, attractors and warps', items: [
    { name: 'Spiral engine', desc: 'A spiral generator: density sets the turns, sharpness squares it, morph changes its profile, and phase, morph and the 3D tilts can each turn by themselves at their own speed.', code: `// Spiral engine: the beam runs from the centre outward in a spiral, every cycle.
// Density is how many turns (Snap keeps whole turns, so the spiral closes cleanly and sounds steadier).
// Sharp squares the spiral off toward a square; Sharp curve decides whether the centre or the edge squares first,
// and Curve multiply sharpens that change. Morph moves the profile from even rings (0) to a widening log spiral
// (0.5) to a flower (1). Phase turns it; Sub phase moves where each pass starts along the arm.
// Each of Phase, Morph, Tilt X and Tilt Y has a Spin speed, in turns per second, that keeps it moving on its own.
// Rotate turns the whole spiral in the screen; Sub spin keeps the start point travelling along the arm.
// Bounce draws out and back in every cycle (a triangle ramp) instead of jumping back to the centre.
// Size pulse swells the spiral Pulse rate times per beat.
slider density(0.5, 32, 6);
slider snap(0, 1, 0);           // 1: whole turns only
slider phase(0, 1, 0);          // turns
slider phaseSpin(-4, 4, 0);     // turns per second
slider subPhase(0, 1, 0);
slider size(0.1, 1.2, 0.8);
slider sharp(0, 1, 0);
slider sharpCurve(-1, 1, 0);    // -1 the centre squares first, +1 the edge squares first
slider curveMul(0.25, 4, 1);
slider morph(0, 1, 0);
slider morphSpin(-2, 2, 0);     // cycles per second through the profiles
slider tiltX(-1, 1, 0);         // half turns
slider tiltXSpin(-2, 2, 0);
slider tiltY(-1, 1, 0);
slider tiltYSpin(-2, 2, 0);
slider zDepth(-1, 1, 0);        // the arm rises out of the screen as it widens: a cone
slider rotate(0, 1, 0);         // turns
slider rotateSpin(-4, 4, 0);    // turns per second
slider subSpin(-4, 4, 0);       // turns of the start point per second
TOGGLE(bounce);
slider sizePulse(0, 1, 0);
slider pulseRate(0, 8, 1);      // swells per beat
float ph = 0; float mo = 0; float tx = 0; float ty = 0; float D = 6; float ro = 0; float sp = 0; float sz = 1;
void frame() {
  ro = fract(ro + rotateSpin * dt); sp = fract(sp + subSpin * dt);
  sz = 1 - sizePulse * (0.5 - 0.5 * cos(TAU * beat * pulseRate));
  ph = fract(ph + phaseSpin * dt); mo = fract(mo + morphSpin * dt * 0.5); tx = fract(tx + tiltXSpin * dt * 0.5); ty = fract(ty + tiltYSpin * dt * 0.5);
  D = snap > 0.5 ? max(1, floor(density + 0.5)) : density;
}
vec3 point(float t) {
  float u = fract(t / TAU + subPhase + sp);
  if (bounce > 0.5) { u = u < 0.5 ? u * 2 : 2 - u * 2; }
  float m = fract(morph + mo * 2);
  m = m > 1 ? 2 - m : m;
  /* the radius along the arm: even rings, widening log spiral, or a flower */
  float rl = u;
  float rg = (exp(u * 3) - 1) / (exp(3) - 1);
  float a = TAU * (D * u + phase + ph);
  float rf = u * (0.75 + 0.25 * cos(a * 5));
  float r = m < 0.5 ? mix(rl, rg, m * 2) : mix(rg, rf, (m - 0.5) * 2);
  /* sharpness: a superellipse, from round toward square, varying along the arm */
  float k = sharp * pow(clamp(0.5 + 0.5 * sharpCurve * (2 * u - 1) * curveMul + (1 - abs(sharpCurve)) * 0.5, 0, 1), curveMul);
  float e = 1 / (1 + k * 6);      // 1 is round; toward 0 it squares off
  float c = cos(a); float s = sin(a);
  float x = sign(c) * pow(abs(c), e); float y = sign(s) * pow(abs(s), e);
  vec3 p = vec3(x * r, y * r, (r - 0.5) * zDepth) * size * sz;
  vec2 q = rot(vec2(p.x, p.y), TAU * (rotate + ro));
  p = vec3(q.x, q.y, p.z);
  p = rotx(p, PI * (tiltX + tx * 2));
  p = roty(p, PI * (tiltY + ty * 2));
  return p;
}
` },
    { name: 'Radar engine', desc: 'A radar sweep: spokes run from an inner to an outer ring, bend, rise into depth and wrap onto a cylinder, while the sweep turns by itself.', code: `// Radar engine: each cycle the beam draws a fan of spokes from the inner ring out to the outer ring, sweeping round.
// Spokes sets how many per sweep and Laps how many times round. Direction turns the sweep the other way below 0.
// Flat at 1 lays the spokes on a disc; toward 0 they stand up round a cylinder. Bend curves every spoke.
// Inner and Outer set where each spoke starts and ends; Inner Z and Outer Z lift each end into depth (swap them to
// turn the tunnel inside out). Protrude pushes the far ends outward. Return chooses how the beam gets back to the
// centre: 0 jumps (pen lifted), 1 runs back along the spoke, 2 spirals back in, 3 draws rings only (no spokes).
// Ratio bunches the drawing toward the centre (above 1) or the rim (below 1). Protrude Y adds to Protrude up and down only.
// Ring cut lifts the pen between spokes or rings. Phase invert draws every other spoke inward, a zigzag with no return.
// Spiral layout widens each spoke after the last, so the fan becomes a spiral. Tunnel invert turns the depth inside out.
slider spokes(1, 64, 12);
slider laps(1, 8, 1);
slider direction(-1, 1, 1);
slider phase(0, 1, 0);           // turns
slider phaseSpin(-4, 4, 0.25);   // turns per second
slider subPhase(0, 1, 0);
slider flat(0, 1, 1);            // 0 cylinder, 1 flat disc
slider sharp(0, 1, 0);
slider sharpCurve(-1, 1, 0);     // -1 the inside squares first, +1 the outside
slider bend(-1, 1, 0);
slider inner(0, 1, 0.1);
slider outer(0, 1.2, 0.9);
slider innerZ(-1, 1, 0);
slider outerZ(-1, 1, 0);
slider protrude(0, 1, 0);
slider ret(0, 3, 0);
slider ratio(0.25, 4, 1);
slider protrudeY(-1, 1, 0);
TOGGLE(ringCut);
TOGGLE(phaseInv);
TOGGLE(spiralLayout);
TOGGLE(tunnelInv);
float ph = 0; float N = 12; float R = 0;
void frame() { ph = fract(ph + phaseSpin * dt); N = max(1, floor(spokes + 0.5)); R = floor(ret + 0.5); }
vec2 sq(float a, float k) {
  float e = 1 / (1 + k * 6);
  float c = cos(a); float s = sin(a);
  return vec2(sign(c) * pow(abs(c), e), sign(s) * pow(abs(s), e));
}
vec3 point(float t) {
  float u = fract(t / TAU + subPhase);
  float L = max(1, floor(laps + 0.5));
  float sd = direction < 0 ? -1 : 1;
  float q = u * N * L;
  float i = floor(q); float f = q - i;           // which spoke, and how far along this spoke's turn of the beam
  float a0 = TAU * (sd * i / N + phase + ph);
  float go = f; float back = 0;
  if (R > 0.5 && R < 2.5) { go = f < 0.5 ? f * 2 : 2 - f * 2; back = f < 0.5 ? 0 : 1; }
  if (phaseInv > 0.5 && fract(i * 0.5) > 0.25) { go = 1 - go; }
  if ((R < 0.5 && phaseInv < 0.5) || ringCut > 0.5) { if (f > 0.92) { pen = 0; } }
  go = pow(go, ratio);
  float a = a0 + bend * go * 1.2 + (R > 1.5 && R < 2.5 && back > 0.5 ? sd * TAU * (1 - go) / N : 0);
  float r = mix(inner, outer, go);
  if (R > 2.5) { r = mix(inner, outer, pow(fract(i / max(1, N - 1)), ratio)); a = a0 + TAU * sd * f / N; }
  if (spiralLayout > 0.5) { r = r * (0.25 + 0.75 * (i + go) / (N * L)); }
  float k = sharp * clamp(0.5 + 0.5 * sharpCurve * (2 * go - 1) + 0.5 * (1 - abs(sharpCurve)), 0, 1);
  vec2 d = sq(a, k);
  float pr = 1 + protrude * go * go;
  float py = 1 + (protrude + protrudeY) * go * go;
  float z = mix(innerZ, outerZ, go);
  if (tunnelInv > 0.5) { z = mix(outerZ, innerZ, go); }
  float tw = tunnelInv > 0.5 ? -0.6 : 0.6;
  /* flat: a disc with depth; cylinder: every spoke stands up the wall of a tube of the outer radius */
  vec3 disc = vec3(d.x * r * pr, d.y * r * py, z);
  vec3 tube = vec3(d.x * outer * pr, (go * 2 - 1) * (outer - inner + 0.2) * py / pr, z + d.y * outer * tw);
  return tube + (disc - tube) * flat;
}
` },
    { name: 'Fractal generator', desc: 'Recursive geometry: every line is replaced by a smaller copy of the same bent line, level after level, and the bend slowly changes so the fractal morphs.', code: `// Fractal generator: each segment is replaced by four smaller ones, bent by the angle, for as many levels as Depth.
// At 60 degrees it is the Koch snowflake; other angles give spikes, squares and lace. Sides closes it into a ring.
slider depth(1, 6, 4);
slider angle(10, 88, 60);      // the bend, in degrees
slider morph(0, 30, 6);        // how far the bend swings, in degrees
slider rate(0, 2, 0.25);       // swings per beat
slider sides(1, 6, 3);
slider spin(-1, 1, 0.05);      // turns per beat
float a = 1;
float n = 3;
void frame() { a = (angle + morph * sin(TAU * beat * rate / 4)) * PI / 180; n = floor(sides + 0.5); copies = n; }
vec2 point(float t) {
  float s = t / TAU;
  float l = 1 / (2 + 2 * cos(a));
  vec2 pos = vec2(0, 0);
  float ang = 0;
  float sc = 1;
  for (int i = 0; i < 6; i++) {
    if (i < floor(depth + 0.5)) {
      float d = min(3, floor(s * 4));
      s = s * 4 - d;
      vec2 st = vec2(0, 0);
      float da = 0;
      if (d > 0.5) { st = vec2(l, 0); da = a; }
      if (d > 1.5) { st = vec2(l + l * cos(a), l * sin(a)); da = 0 - a; }
      if (d > 2.5) { st = vec2(1 - l, 0); da = 0; }
      pos = pos + rot(st, ang) * sc;
      ang = ang + da;
      sc = sc * l;
    }
  }
  pos = pos + rot(vec2(sc * s, 0), ang);
  if (n < 1.5) { return vec2(pos.x * 1.8 - 0.9, pos.y * 1.8 - 0.3); }
  /* a ring of n sides, each side one fractal edge, bending outward */
  float k = copy;
  float r = 0.5 / sin(PI / n);
  float c0 = PI / 2 - k * TAU / n;
  float c1 = PI / 2 - (k + 1) * TAU / n;
  vec2 v0 = vec2(r * cos(c0), r * sin(c0));
  vec2 e = vec2(r * cos(c1), r * sin(c1)) - v0;
  vec2 q = v0 + e * pos.x + vec2(e.y, 0 - e.x) * pos.y;
  return rot(q, TAU * beat * spin / 4) * (1.3 / (r + 0.3));
}
` },
    { name: 'Attractor', desc: 'Strange attractors traced live: Lorenz, Rossler, Aizawa, Thomas and Halvorsen. The trail flows along the attractor as it is drawn.', code: `// Attractor: a strange attractor, solved step by step as the beam draws it. The start of the trail flows along the
// attractor over time, so the whole shape slides and shimmers. Kind: 0 Lorenz, 1 Rossler, 2 Aizawa, 3 Thomas, 4 Halvorsen.
slider kind(0, 4, 0);
slider length(0.2, 1, 0.7);    // how much of the attractor is drawn
slider flow(0, 4, 1);          // how fast the trail flows along it
slider size(0.3, 1.5, 0.9);
float hx = 0.1; float hy = 0; float hz = 0;     // the start of the trail, moving along the attractor
float x = 0; float y = 0; float z = 0;
float K = 0;
vec3 step3(vec3 p, float h) {
  vec3 d = vec3(0, 0, 0);
  if (K < 0.5) { d = vec3(10 * (p.y - p.x), p.x * (28 - p.z) - p.y, p.x * p.y - 8 / 3 * p.z); }
  else if (K < 1.5) { d = vec3(0 - p.y - p.z, p.x + 0.2 * p.y, 0.2 + p.z * (p.x - 5.7)); }
  else if (K < 2.5) { d = vec3((p.z - 0.7) * p.x - 3.5 * p.y, 3.5 * p.x + (p.z - 0.7) * p.y, 0.6 + 0.95 * p.z - p.z * p.z * p.z / 3 - (p.x * p.x + p.y * p.y) * (1 + 0.25 * p.z) + 0.1 * p.z * p.x * p.x * p.x); }
  else if (K < 3.5) { d = vec3(sin(p.y) - 0.19 * p.x, sin(p.z) - 0.19 * p.y, sin(p.x) - 0.19 * p.z); }
  else { d = vec3(0 - 1.89 * p.x - 4 * p.y - 4 * p.z - p.y * p.y, 0 - 1.89 * p.y - 4 * p.z - 4 * p.x - p.z * p.z, 0 - 1.89 * p.z - 4 * p.x - 4 * p.y - p.x * p.x); }
  return p + d * h;
}
float hstep() { if (K < 0.5) return 0.006; if (K < 1.5) return 0.03; if (K < 2.5) return 0.012; if (K < 3.5) return 0.1; return 0.005; }
vec3 view(vec3 p) {
  if (K < 0.5) return vec3(p.x / 24, (p.z - 25) / 24, p.y / 24);
  if (K < 1.5) return vec3(p.x / 13, p.y / 13, (p.z - 4) / 13);
  if (K < 2.5) return vec3(p.x / 1.6, (p.z - 0.6) / 1.6, p.y / 1.6);
  if (K < 3.5) return vec3(p.x / 4.5, p.y / 4.5, p.z / 4.5);
  return vec3(p.x / 11 + 0.35, p.y / 11 + 0.35, p.z / 11 + 0.35);
}
void frame() {
  float k2 = floor(kind + 0.5);
  if (k2 != K) { K = k2; hx = 0.1; hy = 0; hz = 0; if (K > 0.5 && K < 2.5) { hx = 0.1; hy = 0.1; hz = 0.1; } if (K > 3.5) { hx = -1.48; hy = -1.51; hz = 2.04; } }
  vec3 p = vec3(hx, hy, hz);
  float m = floor(flow * dt * 60 + 0.5);
  for (int i = 0; i < 240; i++) { if (i < m) { p = step3(p, hstep()); } }
  if (abs(p.x) + abs(p.y) + abs(p.z) > 500) { p = vec3(0.1, 0.1, 0.1); }
  hx = p.x; hy = p.y; hz = p.z;
}
vec3 point(float t) {
  if (t < 0.000001) { x = hx; y = hy; z = hz; }
  vec3 p = vec3(x, y, z);
  float m = floor(length * 6 + 0.5);
  for (int i = 0; i < 6; i++) { if (i < m) { p = step3(p, hstep()); } }
  x = p.x; y = p.y; z = p.z;
  return view(p) * size;
}
` },
    { name: 'Dimensional fold', obj: 'Flower of life', desc: 'Folds the layer\'s flat object along creases into 3D, like paper being folded and unfolded. Use it on any shape or stack it on a script.', code: `// Dimensional fold: folds the layer's own object along a vertical and a horizontal crease into 3D, and unfolds it again.
// Turn the layer (Rotate X and Y) to see the depth. Works on any shape, or stacked on top of a script.
slider fold(0, 1, 0.8);        // how far it folds: 1 is a right angle
slider rate(0, 2, 0.25);       // folds per beat
slider creases(1, 4, 2);       // 1 folds left and right only, 2 also top and bottom, 3 and 4 add diagonal creases
slider bulge(0, 1, 0.3);       // curves the folded parts like a shell
float a = 0;
void frame() { a = fold * (0.5 - 0.5 * cos(TAU * beat * rate / 4)) * PI / 2; }
vec3 warp(vec3 p, float u) {
  vec3 q = p;
  if (q.x > 0) { q = vec3(q.x * cos(a), q.y, q.z - q.x * sin(a)); }
  else { q = vec3(q.x * cos(a), q.y, q.z + q.x * sin(a)); }
  if (creases > 1.5) {
    float b = a * 0.8;
    if (q.y > 0) { q = vec3(q.x, q.y * cos(b), q.z - q.y * sin(b)); }
  }
  if (creases > 2.5) { float d = (q.x + q.y) * 0.7071; if (d > 0.3) { q = q + vec3(0, 0, 0 - (d - 0.3) * sin(a) * 0.8); } }
  if (creases > 3.5) { float e = (q.y - q.x) * 0.7071; if (e > 0.3) { q = q + vec3(0, 0, 0 - (e - 0.3) * sin(a) * 0.8); } }
  q.z = q.z - bulge * sin(a) * (q.x * q.x + q.y * q.y) * 0.5;
  return q;
}
` },
    { name: 'Quantum drift', obj: 'Rose', desc: 'Every point wanders on its own smooth random path, then the whole object snaps back into place on the beat, like a wave collapsing.', code: `// Quantum drift: each point of the layer's object drifts on its own smooth random path. On every Collapse the drift
// drops to nothing and builds up again. Amount sets how far points stray; Grain sets how many neighbours move together.
slider amount(0, 0.6, 0.15);
slider rate(0, 4, 0.8);        // how fast the paths wander
slider grain(4, 400, 60);      // more grain: neighbouring points move more independently
slider collapse(0, 8, 1);      // beats between collapses, 0 for none
slider depth(0, 1, 0.5);       // share of the drift that goes into depth
float g = 1;
void frame() { g = 1; if (collapse > 0.05) { float f = fract(beat / collapse); g = smoothstep(0, 0.6, f); } }
vec3 warp(vec3 p, float u) {
  float s = u * grain;
  float w = time * rate;
  float dx = noise(s + w * 1.3) * 2 - 1;
  float dy = noise(s + 37.1 + w * 1.1) * 2 - 1;
  float dz = noise(s + 91.7 + w * 0.9) * 2 - 1;
  return p + vec3(dx, dy, dz * depth) * amount * g;
}
` },
    { name: 'Harmonic resonator', obj: 'Circle', desc: 'Adds rings of harmonics to the object: it ripples outward with the 1st to 8th harmonics, which beat against each other as they move.', code: `// Harmonic resonator: the object swells and pinches along its outline with a stack of harmonics (1x, 2x, 3x ...),
// each weaker than the last and moving at its own speed, so they beat against each other like a resonating string.
slider amount(0, 0.5, 0.12);
slider harmonics(1, 8, 5);
slider base(1, 24, 6);         // waves round the outline for the first harmonic
slider drift(-2, 2, 0.3);      // how fast the harmonics travel
slider depth(0, 1, 0.4);       // some of the resonance goes into depth
vec3 warp(vec3 p, float u) {
  float s = 0;
  float zs = 0;
  for (int k = 1; k < 9; k++) {
    if (k < harmonics + 0.5) {
      float ph = TAU * (base * k * u) + time * drift * k * 1.7;
      s = s + sin(ph) / k;
      zs = zs + cos(ph * 0.5) / k;
    }
  }
  return vec3(p.x * (1 + amount * s), p.y * (1 + amount * s), p.z + depth * amount * zs);
}
` },
    { name: 'Feedback tunnel', desc: 'Nested copies of a polygon, each smaller and turned, zooming toward you without end, like a camera pointed at its own screen.', code: `// Feedback tunnel: a polygon inside a polygon inside a polygon ... each copy smaller and turned a little, and the
// whole stack zooms toward you for ever, like a camera filming its own screen.
slider sides(3, 8, 4);
slider copies_(4, 24, 14);     // nested copies
slider twist(-1, 1, 0.12);     // turn from one copy to the next, in turns
slider speed(-2, 2, 0.5);      // copies per beat toward you
slider wobble(0, 0.4, 0.1);    // the centre drifts, so the tunnel bends
float n = 14;
float sd = 4;
void frame() { n = floor(copies_ + 0.5); copies = n; sd = floor(sides + 0.5); }
vec2 point(float t) {
  float d = fract((copy + beat * speed) / n);
  float sc = 0.02 * pow(1.6 / 0.02, d);
  float k = floor(t / TAU * sd);
  float f = t / TAU * sd - k;
  float a0 = TAU * k / sd + PI / 2;
  float a1 = TAU * (k + 1) / sd + PI / 2;
  vec2 p = vec2(cos(a0), sin(a0)) * (1 - f) + vec2(cos(a1), sin(a1)) * f;
  p = rot(p, TAU * twist * (n - d * n));
  vec2 c = vec2(sin(time * 0.7 + d * 3), cos(time * 0.5 + d * 2)) * wobble * (1 - d);
  if (d < 0.05 || sc > 1.5) { pen = 0; }
  return p * sc + c;
}
` },
    { name: 'Particle emitter', desc: 'An emitter sends a stream of particles along a wave path: sine, Lissajous, spiral or circle. They spread as they age and fade at the end.', code: `// Particle emitter: particles leave the emitter one after another and ride along a wave path, spreading as they go.
// Path: 0 sine wave, 1 Lissajous, 2 spiral out, 3 circle.
slider path(0, 3, 0);
slider rate(0.05, 2, 0.4);     // how fast particles travel, in path lengths per beat
slider spread(0, 0.5, 0.12);   // how far they scatter as they age
slider waves(0.5, 6, 2);
slider swing(0, 2, 0.5);       // the path itself sways
void frame() { dotted = 1; }
vec2 route(float a, float i) {
  float P = floor(path + 0.5);
  if (P < 0.5) return vec2(a * 2 - 1, 0.55 * sin(TAU * waves * a + time * swing * 2));
  if (P < 1.5) return vec2(0.8 * sin(TAU * a * waves * 0.5 + time * swing), 0.8 * sin(TAU * a * waves * 0.75));
  if (P < 2.5) return rot(vec2(a * 0.95, 0), TAU * waves * a + time * swing);
  return rot(vec2(0.75, 0), TAU * a + time * swing);
}
vec2 point(float t) {
  float i = floor(t / TAU * 2048);
  float age = fract(beat * rate + hash(i * 1.37));
  vec2 p = route(age, i);
  vec2 jit = vec2(hash(i * 3.1) - 0.5, hash(i * 7.7) - 0.5) * spread * 2 * age;
  if (age > 0.92 && hash(i * 9.3) < (age - 0.92) * 12) { pen = 0; }
  return p + jit;
}
` },
    { name: 'Fractal zoom', desc: 'Zooms for ever into a pattern that repeats inside itself: each polygon holds a smaller, turned copy at its centre and smaller ones at its corners.', code: `// Fractal zoom: a polygon with a smaller turned copy inside it, and small copies at its corners, repeating inside
// one another. The camera keeps zooming in; because every level looks like the next, the zoom never ends.
slider sides(3, 8, 6);
slider levels(4, 16, 10);
slider shrink(0.3, 0.8, 0.55);  // size of each level against the one before
slider twist(-1, 1, 0.08);      // turn between levels, in turns
slider speed(0, 2, 0.4);        // levels per beat
slider corners(0, 1, 1);        // draw the small corner copies
float n = 10;
float sd = 6;
void frame() { n = floor(levels + 0.5); copies = n * 2; sd = floor(sides + 0.5); }
vec2 poly(float f) {
  float k = floor(f * sd);
  float g = f * sd - k;
  float a0 = TAU * k / sd + PI / 2;
  float a1 = TAU * (k + 1) / sd + PI / 2;
  return vec2(cos(a0), sin(a0)) * (1 - g) + vec2(cos(a1), sin(a1)) * g;
}
vec2 point(float t) {
  float lv = mod(copy, n);
  float d = lv + fract(beat * speed);
  float sc = 1.6 * pow(shrink, d - 1);
  float ang = TAU * twist * d;
  float f = t / TAU;
  if (copy < n) {
    if (sc > 2.5 || sc < 0.01) { pen = 0; }
    return rot(poly(f), ang) * sc;
  }
  /* corner copies: one small polygon on each corner of the level */
  if (corners < 0.5) { pen = 0; return vec2(0, 0); }
  float c = floor(f * sd);
  float g = f * sd - c;
  float ac = TAU * c / sd + PI / 2;
  vec2 cc = vec2(cos(ac), sin(ac));
  vec2 q = cc + poly(g) * (1 - shrink) * 0.5;
  if (sc > 2.5 || sc < 0.02) { pen = 0; }
  return rot(q, ang) * sc;
}
` }
  ] },
  { cat: 'Flight and objects', items: [
    { name: 'Trench flight', desc: 'Flying fast down a deep trench: wall frames and gratings rush past, fighters weave ahead, and lasers fire on the beat. Part chooses what this layer draws, so three layers can colour the scene.', code: `// Trench flight: flying down a deep trench between high walls. Frames and gratings rush past, two fighters weave
// ahead and lasers fire on the beat. Part: 0 everything, 1 the trench, 2 fighters and lasers, 3 the cockpit.
// Everything moves with the beat, so three layers running this with Part 1, 2 and 3 stay in step in three colours.
slider part(0, 3, 0);
slider speed(0.5, 6, 2.5);     // frames passed per beat
slider frames(4, 18, 12);
slider gratings(0, 1, 0.3);    // share of frames that carry a grating
slider sway(0, 0.6, 0.25);
slider fire(0, 1, 1);          // lasers on the beat
float n = 12;
float trip = 0;
float cx = 0;
float roll = 0;
float P = 0;
void frame() {
  P = floor(part + 0.5); n = floor(frames + 0.5);
  copies = P < 0.5 ? n + 5 : P < 1.5 ? n + 1 : P < 2.5 ? 3 : 1;
  trip = beat * speed; cx = sway * sin(beat * 0.6); roll = sway * 0.25 * sin(beat * 0.6 + 1.2);
}
vec2 see(vec3 q) {
  float z = max(0.1, q.z);
  if (q.z < 0.1) { pen = 0; }
  return rot(vec2((q.x - cx) / z, (q.y + 0.1) / z) * 0.9, roll);
}
/* a point on a polyline of corners, u from 0 to 1 */
vec2 trench(float u) {
  /* the four long edges: top left, floor left, floor right, top right; the pen lifts between them */
  float k = floor(u * 4); float f = u * 4 - k; float x = k < 1.5 ? -1 : 1; float y = (k < 0.5 || k > 2.5) ? 0.7 : -0.7;
  if (f < 0.04) { pen = 0; }
  return see(vec3(x, y, 0.55 + f * 14));
}
vec2 rib(float u, float i) {
  float z = (i + 1 - fract(trip)) * 14 / n;
  float id = i + floor(trip);
  float k = u * 3; vec3 q = vec3(-1, 0.7, z);
  if (k < 1) { q = vec3(-1, 0.7 - k * 1.4, z); } else if (k < 2) { q = vec3(-1 + (k - 1) * 2, -0.7, z); } else { q = vec3(1, -0.7 + (k - 2) * 1.4, z); }
  if (hash(id * 3.7) < gratings && u > 0.5) {
    /* a grating across part of the trench: a box with two bars */
    float g = (u - 0.5) * 2 * 4; float gk = floor(g); float gf = g - gk; float top = 0.2 + 0.4 * hash(id * 1.9);
    float y0 = gk < 0.5 ? top : gk < 1.5 ? top - 0.35 : gk < 2.5 ? top - 0.7 : top;
    q = vec3(-1 + gf * 2, y0, z);
    if (gk > 2.5) { q = vec3(1 - gf * 2, top - 0.7 * gf, z); }
    if (gf < 0.03 || z < 0.55) { pen = 0; }
    return see(q);
  }
  if (z < 0.55) { pen = 0; }
  return see(q);
}
vec2 fighter(float u, float i) {
  /* an original delta fighter seen from behind: swept wings, a raised tail fin and twin engines */
  float t2 = beat * 0.5 + i * 2.1;
  vec3 c = vec3(0.45 * sin(t2 * 1.3) + cx * 0.5, 0.15 * sin(t2 * 1.7 + i), 3 + 1.2 * sin(t2 * 0.7) + i * 1.5);
  float k = u * 9; float j = floor(k); float f = k - j; vec2 a = vec2(0, 0); vec2 b = vec2(0, 0);
  if (j < 1) { a = vec2(-0.5, -0.05); b = vec2(0, 0.06); } else if (j < 2) { a = vec2(0, 0.06); b = vec2(0.5, -0.05); }
  else if (j < 3) { a = vec2(0.5, -0.05); b = vec2(0.12, -0.08); } else if (j < 4) { a = vec2(0.12, -0.08); b = vec2(-0.12, -0.08); }
  else if (j < 5) { a = vec2(-0.12, -0.08); b = vec2(-0.5, -0.05); } else if (j < 6) { a = vec2(0, 0.06); b = vec2(0, 0.3); }
  else if (j < 7) { a = vec2(0, 0.3); b = vec2(-0.06, 0.04); } else if (j < 8) { a = rot(vec2(0.06, 0), f * TAU) + vec2(-0.12, -0.04); b = a; }
  else { a = rot(vec2(0.06, 0), f * TAU) + vec2(0.12, -0.04); b = a; }
  vec2 p = a + (b - a) * f;
  if ((j > 6.5 && f < 0.05) || (j > 4.5 && j < 5.5 && f < 0.02)) { pen = 0; }
  return see(c + vec3(p.x * 0.9, p.y * 0.9, 0));
}
vec2 laser(float u) {
  float fb = fract(beat * 2);
  if (fire < 0.5 || fb > 0.35) { pen = 0; return vec2(0, -1); }
  float side = u < 0.5 ? -1 : 1; float f = fract(u * 2);
  vec2 a = vec2(side * 0.85, -0.85);
  vec2 b = see(vec3(0.45 * sin((beat * 0.5) * 1.3) + cx * 0.5, 0.15 * sin(beat * 0.85), 3 + 1.2 * sin(beat * 0.35)));
  pen = 1;
  float s = fb / 0.35;
  if (f < 0.04 || f < s * 0.6) { pen = 0; }
  return a + (b - a) * f;
}
vec2 cockpit(float u) {
  float k = u * 6; float j = floor(k); float f = k - j; vec2 a = vec2(-0.9, -1); vec2 b = vec2(-0.5, -0.82);
  if (j > 0.5) { a = vec2(-0.5, -0.82); b = vec2(0.5, -0.82); } if (j > 1.5) { a = vec2(0.5, -0.82); b = vec2(0.9, -1); }
  if (j > 2.5) { a = vec2(-0.18, -0.82); b = vec2(-0.1, -0.72); } if (j > 3.5) { a = vec2(-0.1, -0.72); b = vec2(0.1, -0.72); } if (j > 4.5) { a = vec2(0.1, -0.72); b = vec2(0.18, -0.82); }
  if (j > 2.5 && j < 3.5 && f < 0.05) { pen = 0; }
  return a + (b - a) * f;
}
vec2 point(float t) {
  float u = t / TAU;
  if (P < 0.5) {
    if (copy < 0.5) return trench(u);
    if (copy < n + 0.5) return rib(u, copy - 1);
    if (copy < n + 2.5) return fighter(u, copy - n - 1);
    if (copy < n + 3.5) return laser(u);
    return cockpit(u);
  }
  if (P < 1.5) { if (copy < 0.5) return trench(u); return rib(u, copy - 1); }
  if (P < 2.5) { if (copy < 1.5) return fighter(u, copy); return laser(u); }
  return cockpit(u);
}
` },
    { name: 'Tesseract', desc: 'A four-dimensional cube turning through the fourth dimension: the inner cube swells out through the outer one and turns inside out.', code: `// Tesseract: the 4D cube. Its 16 corners and 32 edges turn in the XW and YW planes and are seen in perspective
// from the fourth dimension, so the inner cube grows out through the outer one, again and again.
slider speedXW(-1, 1, 0.25);   // turns per beat in the XW plane
slider speedYW(-1, 1, 0.1);
slider distance(1.5, 5, 2.6);  // how far the eye sits along W: closer is more distorted
slider size(0.2, 1, 0.5);
float axw = 0; float ayw = 0;
void frame() { copies = 32; axw = TAU * beat * speedXW / 4; ayw = TAU * beat * speedYW / 4; }
float bit(float m, float i) { return mod(floor(m / pow(2, i)), 2); }
vec3 corner(float v) {
  float x = bit(v, 0) * 2 - 1; float y = bit(v, 1) * 2 - 1; float z = bit(v, 2) * 2 - 1; float w = bit(v, 3) * 2 - 1;
  float x2 = x * cos(axw) - w * sin(axw); float w2 = x * sin(axw) + w * cos(axw);
  float y2 = y * cos(ayw) - w2 * sin(ayw); float w3 = y * sin(ayw) + w2 * cos(ayw);
  float k = 1 / (distance - w3);
  return vec3(x2, y2, z) * k * size * 2;
}
vec3 point(float t) {
  float e = copy;
  float d = floor(e / 8); float j = mod(e, 8);
  float p2 = pow(2, d);
  float lo = mod(j, p2); float hi = floor(j / p2);
  float v = hi * p2 * 2 + lo;
  vec3 a = corner(v); vec3 b = corner(v + p2);
  return a + (b - a) * (t / TAU);
}
` },
    { name: 'Cube unfolding', desc: 'A cube opens out in 3D into a flat cross of six squares, then folds itself shut again.', code: `// Cube unfolding: the four sides fall open on their hinges and the lid swings down with the last side, so the cube
// lies flat as a cross of six squares, then folds shut again. Turn the layer to watch it in 3D.
slider seconds(1, 16, 6);      // one full open and close
slider hold(0, 0.6, 0.2);      // time resting closed and open
slider open(0, 1, 0);          // with Auto at 0, sets how far it is open
slider auto(0, 1, 1);
slider size(0.2, 0.9, 0.4);
float a = 0;
float kopen = 0;
void frame() {
  copies = 6;
  float k = open;
  if (auto > 0.5) { float s = tri(time / seconds); k = smoothstep(hold * 0.5, 1 - hold * 0.5, s); }
  kopen = k; a = (1 - k) * PI / 2;
}
vec3 point(float t) {
  float q = t / TAU * 4; float g = floor(q); float f = q - g;
  vec2 sv = vec2(-0.5 + f, 0);
  if (g > 0.5) { sv = vec2(0.5, f); } if (g > 1.5) { sv = vec2(0.5 - f, 1); } if (g > 2.5) { sv = vec2(-0.5, 1 - f); }
  float s = sv.x; float v = sv.y;
  float c = cos(a); float sn = sin(a);
  vec3 p = vec3(s, v - 0.5, 0);
  if (copy > 0.5 && copy < 1.5) { p = vec3(s, 0.5 + v * c, 0 - v * sn); }
  if (copy > 1.5 && copy < 2.5) { p = vec3(s, -0.5 - v * c, 0 - v * sn); }
  if (copy > 2.5 && copy < 3.5) { p = vec3(-0.5 - v * c, s, 0 - v * sn); }
  if (copy > 3.5 && copy < 4.5) { p = vec3(0.5 + v * c, s, 0 - v * sn); }
  if (copy > 4.5) { vec3 e = vec3(s, -0.5 - c, 0 - sn); p = e + vec3(0, 0 - cos(2 * a), 0 - sin(2 * a)) * v; }
  /* keep it centred: the closed cube's middle, or the middle of the flat cross */
  return (p - vec3(0, -0.5 * kopen, -0.5 * (1 - kopen))) * size * 1.1;
}
` }
  ] },
  { cat: 'Fly-through', items: [
    { name: 'Fly-through', obj: 'Torus (mesh)', desc: 'Copies of any object or mesh come out of the distance one after another, tumbling, growing in at the back and dissolving at the front. Choose the object, or stack it on your own script.', code: `// Fly-through: copies of the layer's own object come out of the distance one after another, tumbling as they come.
// New copies grow in at the back and dissolve at the front. Works on any object or mesh: choose one for the layer,
// or stack this on top of your own script with Script stack.
slider count(2, 12, 6);        // copies in flight
slider speed(-2, 2, 0.5);      // copies per beat: above 0 they come toward you, below 0 they fly away
slider tumble(-2, 2, 0.8);     // turns each copy makes on its way
slider fade(0, 1, 0.6);        // how much of the front they dissolve over
slider near(0.5, 4, 2.6);      // size of a copy as it passes you
slider drift(0, 1, 0.3);       // copies swing out along a curve as they come
slider swirl(-2, 2, 0.5);      // turns of that curve
float n = 6;
void frame() { n = floor(count + 0.5); copies = n; }
vec3 warp(vec3 p, float u) {
  float d = fract((copy + beat * speed) / n);
  float a = tumble * TAU * d;
  float c = cos(a);
  float s = sin(a);
  float x = p.x * c + p.z * s;
  float z = p.z * c - p.x * s;
  float c2 = cos(a * 0.5);
  float s2 = sin(a * 0.5);
  float y = p.y * c2 - z * s2;
  z = p.y * s2 + z * c2;
  float k = 0.04 * pow(near / 0.04, d);
  float w = swirl * TAU * d;
  float back = 0;
  if (d < 0.12) back = 1 - d / 0.12;
  float front = 0;
  if (fade > 0.01) front = (d - 1 + 0.6 * fade) / (0.6 * fade);
  if (hash(floor(u * 4096) + copy * 7919) < max(back, front)) pen = 0;
  return vec3(x * k + drift * d * k * cos(w), y * k + drift * d * k * sin(w), z * k * 0.3);
}
` },
    { name: 'Coil spiral', desc: 'A spring wound round a curved spine, like a bent slinky. Add the Fly-through effect to send it flying.', code: `// Coil spiral: a spring wound round a curved spine, like a bent slinky. Add the Fly-through effect to send it flying.
slider coils(4, 60, 26);       // turns of the spring
slider thickness(0.02, 0.4, 0.13);
slider bend(0.05, 1.4, 0.7);   // how far the spine curls: 1 is a full ring
slider length(0.5, 3, 1.9);
slider rise(-1, 1, 0.25);      // the spine also climbs in depth
slider roll(-2, 2, 0.25);      // the spring rolls along its spine, in turns per beat
float r0 = 0;
void frame() { r0 = beat * roll * TAU; }
vec3 point(float t) {
  float s = t / TAU;
  float R = length / (bend * TAU);
  float a = (s - 0.5) * bend * TAU;
  float h = R * (1 - cos(bend * PI)) * 0.5;
  float w = coils * TAU * s + r0;
  float x = R * sin(a) - thickness * cos(w) * sin(a);
  float y = R * (1 - cos(a)) - h + thickness * cos(w) * cos(a);
  return vec3(x, y, rise * (s - 0.5) + thickness * sin(w));
}
` },
    { name: 'Coil fly-through', desc: 'Coiled spirals tumble toward you; new ones coil up out of nothing at the back and dissolve at the front.', code: `// Coil fly-through: coiled spirals tumble toward you out of the distance. Each new one forms at the back, coiling up
// out of nothing, then spins and swells as it comes and dissolves at the front. No two in a row are alike.
slider count(2, 10, 6);        // spirals in flight
slider speed(-2, 2, 0.5);      // spirals per beat: above 0 they come toward you
slider tumble(-2, 2, 0.7);     // turns each makes on its way
slider fade(0, 1, 0.45);       // how much of the front they dissolve over
slider coils(4, 40, 22);       // turns of each spring
slider thickness(0.04, 0.5, 0.16);
slider bend(0.1, 1.2, 0.6);    // how far each spine curls
slider near(0.5, 4, 1.7);      // size as it passes you
slider drift(0, 1, 0.5);      // spirals swing out along a curve
float n = 6;
void frame() { n = floor(count + 0.5); copies = n; }
vec3 point(float t) {
  float q = (copy + beat * speed) / n;
  float d = fract(q);
  float id = copy + 17 * floor(q);
  float g = smoothstep(0, 0.3, d);
  float s = t / TAU * (0.08 + 0.92 * g);
  float b = bend * (0.6 + 0.8 * hash(id));
  float R = 1.8 / (b * TAU);
  float a = (s - 0.5) * b * TAU;
  float w = coils * TAU * s;
  float x = R * sin(a) - thickness * cos(w) * sin(a);
  float y = R * (1 - cos(a)) - R * 0.5 + thickness * cos(w) * cos(a);
  float z = thickness * sin(w) + 0.3 * (s - 0.5);
  float r = tumble * TAU * d + hash(id + 3) * TAU;
  float c = cos(r);
  float e = sin(r);
  float x2 = x * c + z * e;
  z = z * c - x * e;
  float c2 = cos(r * 0.5);
  float e2 = sin(r * 0.5);
  float y2 = y * c2 - z * e2;
  z = y * e2 + z * c2;
  float k = 0.04 * pow(near / 0.04, d);
  float wa = TAU * (d * 0.5 + hash(id + 7));
  float back = 0;
  if (d < 0.2) back = 0.6 - 3 * d;
  float front = 0;
  if (fade > 0.01) front = (d - 1 + 0.6 * fade) / (0.6 * fade);
  if (hash(floor(t * 652) + copy * 7919) < max(back, front)) pen = 0;
  return vec3(x2 * k + drift * d * k * cos(wa), y2 * k + drift * d * k * sin(wa), z * k * 0.3);
}
` },
    { name: 'Forming spirals', desc: 'Flat spirals wind themselves up in the distance and spin toward you, unravelling at the front.', code: `// Forming spirals: flat spirals wind themselves up in the distance, spinning as they come toward you,
// and unravel into dust at the front while new ones form behind them.
slider count(2, 10, 5);        // spirals in flight
slider speed(-2, 2, 0.5);      // spirals per beat
slider turns(1, 12, 5);        // turns of each spiral
slider spin(-3, 3, 1);         // turns each spins on its way
slider fade(0, 1, 0.5);        // how much of the front they dissolve over
slider near(0.5, 4, 2.2);      // size as it passes you
slider arms(1, 4, 1);          // arms per spiral
float n = 5;
void frame() { n = floor(count + 0.5); copies = n; }
vec3 point(float t) {
  float q = (copy + beat * speed) / n;
  float d = fract(q);
  float id = copy + 17 * floor(q);
  float g = smoothstep(0, 0.35, d);
  float m = floor(arms + 0.5);
  float v = fract(t / TAU * m);
  float arm = floor(t / TAU * m);
  float s = v * g;
  float a = turns * TAU * s + spin * TAU * d + arm * TAU / m + hash(id) * TAU;
  float k = 0.04 * pow(near / 0.04, d);
  float front = 0;
  if (fade > 0.01) front = (d - 1 + 0.6 * fade) / (0.6 * fade);
  if (hash(floor(t * 652) + copy * 7919) < front) pen = 0;
  if (v < 0.004) pen = 0;
  return vec3(s * cos(a) * k, s * sin(a) * k, (s - 0.5) * 0.4 * k);
}
` }
  ] },
  { cat: 'Layer masks', items: [
    { name: 'Porthole', desc: 'From the Porthole preset: a window of any shape (circle, square, star, heart or a shape you add) that cuts any set of layers to its inside. Put it on the top layer and switch cut_layer1 to cut_layer4 to choose which layers it cuts.', code: `// Porthole: a window. Every layer switched on below is cut to the inside of the circle.
slider cut_layer1(0, 1, 1);   // 1: this layer cuts layer 1 to the inside of the shape
slider cut_layer2(0, 1, 1);   // 1: and layer 2 (and so on; switch them at any time)
slider cut_layer3(0, 1, 0);
slider cut_layer4(0, 1, 0);
slider keep_outside(0, 1, 0); // 1: hide the inside instead of the outside
slider onto_edge(0, 1, 0);    // 1: hidden parts slide onto the edge, so the mask also works on a hardware scope
slider show(0, 1, 1);         // 0: the mask works but is not drawn
slider radius(0.05, 1.2, 0.62);
slider breathe(0, 0.3, 0);     // how much it swells on each bar
slider cx(-1, 1, 0);
slider cy(-1, 1, 0);
slider form(0, 7, 0);          // the shape: 0 circle, 1 square, 2 diamond, 3 triangle, 4 hexagon, 5 star, 6 heart, 7 the first shape added with Add Shapes
slider angle(0, 360, 0);       // turns the shape
float r = 0.62;
void frame() {
  mask(8 + step(0.5, cut_layer1) + 2 * step(0.5, cut_layer2) + 4 * step(0.5, cut_layer3) + 8 * step(0.5, cut_layer4), keep_outside > 0.5, onto_edge > 0.5, show >= 0.5);
  float f = 1 - fract(beat / 4);
  r = radius * (1 + breathe * f * f);
}
/* the mask's outline at size 1: a regular shape, a star, a heart or a shape added to the layer */
vec2 poly(float t, float n, float a, float inner) {
  float u = t / TAU * n;
  float i = floor(u);
  float f = u - i;
  float r0 = 1;
  float r1 = 1;
  if (inner > 0) { if (mod(i, 2) > 0.5) r0 = inner; else r1 = inner; }
  float a0 = a + i * TAU / n;
  float a1 = a0 + TAU / n;
  return vec2(cos(a0) * r0 * (1 - f) + cos(a1) * r1 * f, sin(a0) * r0 * (1 - f) + sin(a1) * r1 * f);
}
vec2 outline(float t) {
  float k = floor(form + 0.5);
  vec2 p = vec2(cos(t), sin(t));
  if (k > 0.5 && k < 1.5) p = poly(t, 4, PI / 4, 0) * 1.2;
  else if (k > 1.5 && k < 2.5) p = poly(t, 4, PI / 2, 0);
  else if (k > 2.5 && k < 3.5) p = poly(t, 3, PI / 2, 0) * 1.15;
  else if (k > 3.5 && k < 4.5) p = poly(t, 6, PI / 2, 0);
  else if (k > 4.5 && k < 5.5) p = poly(t, 10, PI / 2, 0.45) * 1.1;
  else if (k > 5.5 && k < 6.5) { float s = sin(t); p = vec2(16 * s * s * s, 13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t) + 3) * 0.0625; }
  else if (k > 6.5) { if (shapes() > 0) { vec3 q = shape(1, t / TAU); p = vec2(q.x, q.y); } }
  float c = cos(angle / 180 * PI);
  float d = sin(angle / 180 * PI);
  return vec2(p.x * c - p.y * d, p.x * d + p.y * c);
}
vec2 point(float t) { return vec2(cx, cy) + outline(t) * r; }
` },
    { name: 'Lens over the city', desc: 'From the Lens over the city preset: a lens of any shape that circles over the chosen layers in time with the tempo; only what lies under it is drawn.', code: `// Lens over the city: a round lens that circles in time with the tempo. The layers switched on are drawn only under it.
slider cut_layer1(0, 1, 1);   // 1: this layer cuts layer 1 to the inside of the shape
slider cut_layer2(0, 1, 0);   // 1: and layer 2 (and so on; switch them at any time)
slider cut_layer3(0, 1, 0);
slider cut_layer4(0, 1, 0);
slider keep_outside(0, 1, 0); // 1: hide the inside instead of the outside
slider onto_edge(0, 1, 0);    // 1: hidden parts slide onto the edge, so the mask also works on a hardware scope
slider show(0, 1, 1);         // 0: the mask works but is not drawn
slider radius(0.05, 1, 0.46);
slider reach(0, 0.9, 0.36);    // how far from the centre it circles
slider bars(1, 32, 4);         // bars for one full circle
slider squash(0.2, 1, 1);      // 1: a round path, lower: an oval
slider form(0, 7, 0);          // the shape: 0 circle, 1 square, 2 diamond, 3 triangle, 4 hexagon, 5 star, 6 heart, 7 the first shape added with Add Shapes
slider angle(0, 360, 0);       // turns the shape
float px = 0;
float py = 0;
void frame() {
  mask(8 + step(0.5, cut_layer1) + 2 * step(0.5, cut_layer2) + 4 * step(0.5, cut_layer3) + 8 * step(0.5, cut_layer4), keep_outside > 0.5, onto_edge > 0.5, show >= 0.5);
  float a = beat / 4 / floor(bars) * TAU;
  px = reach * cos(a);
  py = reach * squash * sin(a);
}
/* the mask's outline at size 1: a regular shape, a star, a heart or a shape added to the layer */
vec2 poly(float t, float n, float a, float inner) {
  float u = t / TAU * n;
  float i = floor(u);
  float f = u - i;
  float r0 = 1;
  float r1 = 1;
  if (inner > 0) { if (mod(i, 2) > 0.5) r0 = inner; else r1 = inner; }
  float a0 = a + i * TAU / n;
  float a1 = a0 + TAU / n;
  return vec2(cos(a0) * r0 * (1 - f) + cos(a1) * r1 * f, sin(a0) * r0 * (1 - f) + sin(a1) * r1 * f);
}
vec2 outline(float t) {
  float k = floor(form + 0.5);
  vec2 p = vec2(cos(t), sin(t));
  if (k > 0.5 && k < 1.5) p = poly(t, 4, PI / 4, 0) * 1.2;
  else if (k > 1.5 && k < 2.5) p = poly(t, 4, PI / 2, 0);
  else if (k > 2.5 && k < 3.5) p = poly(t, 3, PI / 2, 0) * 1.15;
  else if (k > 3.5 && k < 4.5) p = poly(t, 6, PI / 2, 0);
  else if (k > 4.5 && k < 5.5) p = poly(t, 10, PI / 2, 0.45) * 1.1;
  else if (k > 5.5 && k < 6.5) { float s = sin(t); p = vec2(16 * s * s * s, 13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t) + 3) * 0.0625; }
  else if (k > 6.5) { if (shapes() > 0) { vec3 q = shape(1, t / TAU); p = vec2(q.x, q.y); } }
  float c = cos(angle / 180 * PI);
  float d = sin(angle / 180 * PI);
  return vec2(p.x * c - p.y * d, p.x * d + p.y * c);
}
vec2 point(float t) { return vec2(px, py) + outline(t) * radius; }
` },
    { name: 'Moon window', desc: 'From the Moon window preset: a window of any shape that swells on every beat and cuts the chosen layers to its inside.', code: `// Moon window: a window that swells on every beat. The layers switched on are cut to its inside.
slider cut_layer1(0, 1, 1);   // 1: this layer cuts layer 1 to the inside of the shape
slider cut_layer2(0, 1, 1);   // 1: and layer 2 (and so on; switch them at any time)
slider cut_layer3(0, 1, 0);
slider cut_layer4(0, 1, 0);
slider keep_outside(0, 1, 0); // 1: hide the inside instead of the outside
slider onto_edge(0, 1, 0);    // 1: hidden parts slide onto the edge, so the mask also works on a hardware scope
slider show(0, 1, 1);         // 0: the mask works but is not drawn
slider radius(0.05, 1, 0.55);
slider pulse(0, 0.5, 0.2);     // how much it swells on the beat
slider rate(0.25, 4, 1);       // pulses per beat
slider form(0, 7, 0);          // the shape: 0 circle, 1 square, 2 diamond, 3 triangle, 4 hexagon, 5 star, 6 heart, 7 the first shape added with Add Shapes
slider angle(0, 360, 0);       // turns the shape
float r = 0.55;
void frame() {
  mask(8 + step(0.5, cut_layer1) + 2 * step(0.5, cut_layer2) + 4 * step(0.5, cut_layer3) + 8 * step(0.5, cut_layer4), keep_outside > 0.5, onto_edge > 0.5, show >= 0.5);
  float f = 1 - fract(beat * rate);
  r = radius * (1 + pulse * f * f * f);
}
/* the mask's outline at size 1: a regular shape, a star, a heart or a shape added to the layer */
vec2 poly(float t, float n, float a, float inner) {
  float u = t / TAU * n;
  float i = floor(u);
  float f = u - i;
  float r0 = 1;
  float r1 = 1;
  if (inner > 0) { if (mod(i, 2) > 0.5) r0 = inner; else r1 = inner; }
  float a0 = a + i * TAU / n;
  float a1 = a0 + TAU / n;
  return vec2(cos(a0) * r0 * (1 - f) + cos(a1) * r1 * f, sin(a0) * r0 * (1 - f) + sin(a1) * r1 * f);
}
vec2 outline(float t) {
  float k = floor(form + 0.5);
  vec2 p = vec2(cos(t), sin(t));
  if (k > 0.5 && k < 1.5) p = poly(t, 4, PI / 4, 0) * 1.2;
  else if (k > 1.5 && k < 2.5) p = poly(t, 4, PI / 2, 0);
  else if (k > 2.5 && k < 3.5) p = poly(t, 3, PI / 2, 0) * 1.15;
  else if (k > 3.5 && k < 4.5) p = poly(t, 6, PI / 2, 0);
  else if (k > 4.5 && k < 5.5) p = poly(t, 10, PI / 2, 0.45) * 1.1;
  else if (k > 5.5 && k < 6.5) { float s = sin(t); p = vec2(16 * s * s * s, 13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t) + 3) * 0.0625; }
  else if (k > 6.5) { if (shapes() > 0) { vec3 q = shape(1, t / TAU); p = vec2(q.x, q.y); } }
  float c = cos(angle / 180 * PI);
  float d = sin(angle / 180 * PI);
  return vec2(p.x * c - p.y * d, p.x * d + p.y * c);
}
vec2 point(float t) { return outline(t) * r; }
` },
    { name: 'Circle mask', desc: 'A circle, square, star, heart or any added shape that hides whatever another layer draws outside it. Choose the masked layer with target (0 the layer below, 1 to 4, 5 all others) at any time.', code: `// A shape that masks another layer: whatever that layer draws outside the circle is hidden.
slider target(0, 5, 0);       // what it masks: 0 the layer below, 1 to 4 that layer, 5 every other layer
slider keep_outside(0, 1, 0); // 1: hide the inside instead of the outside
slider onto_edge(0, 1, 0);    // 1: hidden parts slide onto the edge, so the mask also works on a hardware scope
slider show(0, 1, 1);         // 0: the mask works but is not drawn
slider radius(0.05, 1, 0.5);
slider cx(-1, 1, 0);
slider cy(-1, 1, 0);
slider form(0, 7, 0);          // the shape: 0 circle, 1 square, 2 diamond, 3 triangle, 4 hexagon, 5 star, 6 heart, 7 the first shape added with Add Shapes
slider angle(0, 360, 0);       // turns the shape
void frame() {
  mask(floor(target + 0.5), keep_outside > 0.5, onto_edge > 0.5, show >= 0.5);
}
/* the mask's outline at size 1: a regular shape, a star, a heart or a shape added to the layer */
vec2 poly(float t, float n, float a, float inner) {
  float u = t / TAU * n;
  float i = floor(u);
  float f = u - i;
  float r0 = 1;
  float r1 = 1;
  if (inner > 0) { if (mod(i, 2) > 0.5) r0 = inner; else r1 = inner; }
  float a0 = a + i * TAU / n;
  float a1 = a0 + TAU / n;
  return vec2(cos(a0) * r0 * (1 - f) + cos(a1) * r1 * f, sin(a0) * r0 * (1 - f) + sin(a1) * r1 * f);
}
vec2 outline(float t) {
  float k = floor(form + 0.5);
  vec2 p = vec2(cos(t), sin(t));
  if (k > 0.5 && k < 1.5) p = poly(t, 4, PI / 4, 0) * 1.2;
  else if (k > 1.5 && k < 2.5) p = poly(t, 4, PI / 2, 0);
  else if (k > 2.5 && k < 3.5) p = poly(t, 3, PI / 2, 0) * 1.15;
  else if (k > 3.5 && k < 4.5) p = poly(t, 6, PI / 2, 0);
  else if (k > 4.5 && k < 5.5) p = poly(t, 10, PI / 2, 0.45) * 1.1;
  else if (k > 5.5 && k < 6.5) { float s = sin(t); p = vec2(16 * s * s * s, 13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t) + 3) * 0.0625; }
  else if (k > 6.5) { if (shapes() > 0) { vec3 q = shape(1, t / TAU); p = vec2(q.x, q.y); } }
  float c = cos(angle / 180 * PI);
  float d = sin(angle / 180 * PI);
  return vec2(p.x * c - p.y * d, p.x * d + p.y * c);
}
vec2 point(float t) { return vec2(cx, cy) + outline(t) * radius; }
` },
    { name: 'Iris mask', desc: 'A shape mask that opens and closes in time with the tempo, like an iris wipe.', code: `// An iris: a shape mask that opens and closes in time with the tempo, like the end of an old film.
slider target(0, 5, 0);       // what it masks: 0 the layer below, 1 to 4 that layer, 5 every other layer
slider keep_outside(0, 1, 0); // 1: hide the inside instead of the outside
slider onto_edge(0, 1, 0);    // 1: hidden parts slide onto the edge, so the mask also works on a hardware scope
slider show(0, 1, 1);         // 0: the mask works but is not drawn
slider bars(1, 16, 2);        // bars for one open and close
slider smallest(0, 0.5, 0.03);
slider largest(0.2, 1.4, 0.9);
slider hold(0, 0.8, 0.4);     // how long it stays open
slider form(0, 7, 0);          // the shape: 0 circle, 1 square, 2 diamond, 3 triangle, 4 hexagon, 5 star, 6 heart, 7 the first shape added with Add Shapes
slider angle(0, 360, 0);       // turns the shape
float r = 0.5;
void frame() {
  mask(floor(target + 0.5), keep_outside > 0.5, onto_edge > 0.5, show >= 0.5);
  float c = fract(beat / 4 / floor(bars));
  float h = hold * 0.5;
  float o = smoothstep(0, 0.5 - h, c) * (1 - smoothstep(0.5 + h, 1, c));
  r = smallest + (largest - smallest) * o;
}
/* the mask's outline at size 1: a regular shape, a star, a heart or a shape added to the layer */
vec2 poly(float t, float n, float a, float inner) {
  float u = t / TAU * n;
  float i = floor(u);
  float f = u - i;
  float r0 = 1;
  float r1 = 1;
  if (inner > 0) { if (mod(i, 2) > 0.5) r0 = inner; else r1 = inner; }
  float a0 = a + i * TAU / n;
  float a1 = a0 + TAU / n;
  return vec2(cos(a0) * r0 * (1 - f) + cos(a1) * r1 * f, sin(a0) * r0 * (1 - f) + sin(a1) * r1 * f);
}
vec2 outline(float t) {
  float k = floor(form + 0.5);
  vec2 p = vec2(cos(t), sin(t));
  if (k > 0.5 && k < 1.5) p = poly(t, 4, PI / 4, 0) * 1.2;
  else if (k > 1.5 && k < 2.5) p = poly(t, 4, PI / 2, 0);
  else if (k > 2.5 && k < 3.5) p = poly(t, 3, PI / 2, 0) * 1.15;
  else if (k > 3.5 && k < 4.5) p = poly(t, 6, PI / 2, 0);
  else if (k > 4.5 && k < 5.5) p = poly(t, 10, PI / 2, 0.45) * 1.1;
  else if (k > 5.5 && k < 6.5) { float s = sin(t); p = vec2(16 * s * s * s, 13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t) + 3) * 0.0625; }
  else if (k > 6.5) { if (shapes() > 0) { vec3 q = shape(1, t / TAU); p = vec2(q.x, q.y); } }
  float c = cos(angle / 180 * PI);
  float d = sin(angle / 180 * PI);
  return vec2(p.x * c - p.y * d, p.x * d + p.y * c);
}
vec2 point(float t) { return outline(t) * r; }
` },
    { name: 'Spotlight mask', desc: 'A shape mask that wanders over another layer in time with the tempo; only what is under the light is drawn.', code: `// A spotlight: a shape mask that wanders over the other layer in time with the tempo.
slider target(0, 5, 0);       // what it masks: 0 the layer below, 1 to 4 that layer, 5 every other layer
slider keep_outside(0, 1, 0); // 1: hide the inside instead of the outside
slider onto_edge(0, 1, 0);    // 1: hidden parts slide onto the edge, so the mask also works on a hardware scope
slider show(0, 1, 1);         // 0: the mask works but is not drawn
slider radius(0.05, 0.8, 0.3);
slider reach(0, 0.9, 0.55);   // how far it wanders
slider bars(1, 32, 4);        // bars for one figure-of-eight
slider form(0, 7, 0);          // the shape: 0 circle, 1 square, 2 diamond, 3 triangle, 4 hexagon, 5 star, 6 heart, 7 the first shape added with Add Shapes
slider angle(0, 360, 0);       // turns the shape
float px = 0;
float py = 0;
void frame() {
  mask(floor(target + 0.5), keep_outside > 0.5, onto_edge > 0.5, show >= 0.5);
  float a = beat / 4 / floor(bars) * TAU;
  px = reach * sin(a);
  py = reach * 0.6 * sin(a * 2);
}
/* the mask's outline at size 1: a regular shape, a star, a heart or a shape added to the layer */
vec2 poly(float t, float n, float a, float inner) {
  float u = t / TAU * n;
  float i = floor(u);
  float f = u - i;
  float r0 = 1;
  float r1 = 1;
  if (inner > 0) { if (mod(i, 2) > 0.5) r0 = inner; else r1 = inner; }
  float a0 = a + i * TAU / n;
  float a1 = a0 + TAU / n;
  return vec2(cos(a0) * r0 * (1 - f) + cos(a1) * r1 * f, sin(a0) * r0 * (1 - f) + sin(a1) * r1 * f);
}
vec2 outline(float t) {
  float k = floor(form + 0.5);
  vec2 p = vec2(cos(t), sin(t));
  if (k > 0.5 && k < 1.5) p = poly(t, 4, PI / 4, 0) * 1.2;
  else if (k > 1.5 && k < 2.5) p = poly(t, 4, PI / 2, 0);
  else if (k > 2.5 && k < 3.5) p = poly(t, 3, PI / 2, 0) * 1.15;
  else if (k > 3.5 && k < 4.5) p = poly(t, 6, PI / 2, 0);
  else if (k > 4.5 && k < 5.5) p = poly(t, 10, PI / 2, 0.45) * 1.1;
  else if (k > 5.5 && k < 6.5) { float s = sin(t); p = vec2(16 * s * s * s, 13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t) + 3) * 0.0625; }
  else if (k > 6.5) { if (shapes() > 0) { vec3 q = shape(1, t / TAU); p = vec2(q.x, q.y); } }
  float c = cos(angle / 180 * PI);
  float d = sin(angle / 180 * PI);
  return vec2(p.x * c - p.y * d, p.x * d + p.y * c);
}
vec2 point(float t) { return vec2(px, py) + outline(t) * radius; }
` },
    { name: 'Window mask', desc: 'A rounded-rectangle mask, with its size, corners and position as sliders.', code: `// A window: a rounded rectangle that masks another layer.
slider target(0, 5, 0);       // what it masks: 0 the layer below, 1 to 4 that layer, 5 every other layer
slider keep_outside(0, 1, 0); // 1: hide the inside instead of the outside
slider onto_edge(0, 1, 0);    // 1: hidden parts slide onto the edge, so the mask also works on a hardware scope
slider show(0, 1, 1);         // 0: the mask works but is not drawn
slider width(0.1, 2, 1.2);
slider height(0.1, 2, 0.7);
slider corner(0, 0.5, 0.12);
slider cx(-1, 1, 0);
slider cy(-1, 1, 0);
void frame() {
  mask(floor(target + 0.5), keep_outside > 0.5, onto_edge > 0.5, show >= 0.5);
}
vec2 point(float t) {
  /* round the rectangle: four straight sides and four quarter circles, in order round the shape */
  float w = width / 2;
  float h = height / 2;
  float c = min(corner, min(w, h));
  float sx = w - c;
  float sy = h - c;
  float per = 4 * (sx + sy) + TAU * c;
  float d = t / TAU * per;
  vec2 p = vec2(0, 0);
  float seg = 2 * sy;
  if (d < seg) p = vec2(w, d - sy);
  else if (d < seg + PI / 2 * c) { float a = (d - seg) / c; p = vec2(sx + c * cos(a), sy + c * sin(a)); }
  else if (d < seg + PI / 2 * c + 2 * sx) { float e = d - seg - PI / 2 * c; p = vec2(sx - e, h); }
  else if (d < seg * 1 + PI * c + 2 * sx) { float a = PI / 2 + (d - seg - PI / 2 * c - 2 * sx) / c; p = vec2(0 - sx + c * cos(a), sy + c * sin(a)); }
  else if (d < 2 * seg + PI * c + 2 * sx) { float e = d - seg - PI * c - 2 * sx; p = vec2(0 - w, sy - e); }
  else if (d < 2 * seg + 1.5 * PI * c + 2 * sx) { float a = PI + (d - 2 * seg - PI * c - 2 * sx) / c; p = vec2(0 - sx + c * cos(a), 0 - sy + c * sin(a)); }
  else if (d < 2 * seg + 1.5 * PI * c + 4 * sx) { float e = d - 2 * seg - 1.5 * PI * c - 2 * sx; p = vec2(0 - sx + e, 0 - h); }
  else { float a = 1.5 * PI + (d - 2 * seg - 1.5 * PI * c - 4 * sx) / c; p = vec2(sx + c * cos(a), 0 - sy + c * sin(a)); }
  return p + vec2(cx, cy);
}
` },
    { name: 'Object mask', desc: 'Turns the layer\'s own object into a mask for another layer. Choose a closed object such as a heart or star first.', code: `// Makes the layer's own object a mask: choose any closed object (a heart, a star, text...) and it masks another layer.
slider target(0, 5, 0);       // what it masks: 0 the layer below, 1 to 4 that layer, 5 every other layer
slider keep_outside(0, 1, 0); // 1: hide the inside instead of the outside
slider onto_edge(0, 1, 0);    // 1: hidden parts slide onto the edge, so the mask also works on a hardware scope
slider show(0, 1, 1);         // 0: the mask works but is not drawn
slider grow(0.3, 2, 1);       // size of the mask
void frame() {
  mask(floor(target + 0.5), keep_outside > 0.5, onto_edge > 0.5, show >= 0.5);
}
vec3 warp(vec3 p, float u) { return p * grow; }
` }
  ] }
];
if (typeof module !== 'undefined') module.exports = ScriptLib;
