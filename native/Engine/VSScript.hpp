// VectaSonic live-code interpreter (C++ port of compile() in src/engine.js).
// A script is parsed once, off the audio thread, into a tree. Running it allocates nothing,
// so run(), warp() and frame() are safe to call from the render thread.
#pragma once
#include <cctype>
#include <cmath>
#include <cstring>
#include <map>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

namespace vs {

struct Val {
    double x = 0, y = 0, z = 0;
    int n = 0;                       // 0 = number (in x), 2 = vec2, 3 = vec3
    Val() {}
    Val(double a) : x(a) {}
    Val(double a, double b) : x(a), y(b), n(2) {}
    Val(double a, double b, double c) : x(a), y(b), z(c), n(3) {}
    double at(int i) const { return i == 0 ? x : i == 1 ? y : z; }
    void set(int i, double v) { if (i == 0) x = v; else if (i == 1) y = v; else z = v; }
};

struct ScriptEnv { double time = 0, mouseX = 0, mouseY = 0, bpm = 120, beat = 0, dt = 0, layer = 0, copy = 0; int ops = 0, calls = 0; const float* lv = nullptr; const float* base = nullptr; int bn = 0; double sr = 48000, gt = 0, gp = 0; const float* xt[4] = { nullptr, nullptr, nullptr, nullptr }; int xn[4] = { 0, 0, 0, 0 }; double tx = 0, ty = 0, tz = 0; int mkT = -1, mkI = 0, mkE = 0, mkS = 1; };
struct Slider { std::string name; double min = 0, max = 1, def = 0.5; int g = 0; int kind = 0; };   // kind: 0 continuous, 1 whole numbers, 2 on/off

class Script {
public:
    std::vector<Slider> sliders;
    ScriptEnv env;
    std::vector<Val> G;              // globals: 0 pen, 1 fade, 2 dotted, 3 copies, then the script's own
    bool hasPoint = false, hasWarp = false;
    bool unit = false;               // true when the shape function is gen(t), the OsciStudio form, with t running 0 .. 1
    bool failed = false;             // set when a run-time limit is hit; cleared by the caller
    bool camp = false;               // the camera copy: its sliders follow the Global camera parameters
    const char* error = "";
    std::vector<std::pair<std::string, double>> own;   // slider values carried by a pinned or stacked script

    explicit Script(const std::string& src) { parse(src); }
    void setSlider(int i, double v) { const int k = sliders[i].kind; G[sliders[i].g].x = k == 1 ? std::trunc(v) : k == 2 ? (v >= 0.5 ? 1.0 : 0.0) : v; G[sliders[i].g].n = 0; }
    void frame() {
        // oscillators advance once per redraw, by the time since the last one
        for (size_t i = 0; i < phasors.size(); i++) {
            Phasor& ph = phasors[i]; double& t = PT[i].x; if (!ph.own) ph.freq = G[sliders[ph.si].g].x;
            ph.didReset = 0; t += ph.freq * env.dt;
            if (ph.oneShot != 0) { if (t > 1) t = 1; } else if (t >= 1 || t < 0) { t -= std::floor(t); ph.didReset = 1; }
        }
        if (fr && fr->np == 0) { F = fr->frame.data(); ex(fr->body); }
    }
    Val run(double t) { pt->frame[0] = Val(t); F = pt->frame.data(); RV = Val(); ex(pt->body); return RV; }
    Val warp(const Val& p, double u) { wp->frame[0] = p; wp->frame[1] = Val(u); F = wp->frame.data(); RV = Val(); ex(wp->body); return RV; }

private:
    enum Op { NUM, LOCAL, GLOBAL, ENVF, ENVOBJ, MEMBER, NEG, NOT, PREINC, POSTINC, BIN, AND, OR, CMP, ASSIGN, ASSIGNC, TERN, CALLFN, CALLB, LEVEL,
              VEC, CTOR, INDEX, METHOD, CAST, PHASOR, PHFIELD, PHMETH, PHSET, OENV,
              SEQ, DECL, IF, WHILE, FOR, RET, EXPR };
    struct Phasor { double freq = 1, didReset = 0, oneShot = 0; bool own = false; int si = 0; };
    std::vector<Phasor> phasors; std::vector<Val> PT; std::map<std::string, int> pmap; bool osci = false;
    struct Func;
    struct Node {
        Op op; double num = 0; int slot = 0, k = 0, argc = 0, line = 0, dim = 0; bool global = false, intv = false;
        Node *a = nullptr, *b = nullptr, *c = nullptr, *d = nullptr; Func* fn = nullptr; std::vector<Node*> list;
    };
    struct Func { int np = 0; Node* body = nullptr; std::vector<Val> frame; bool busy = false; std::vector<bool> ip; };
    struct Tok { char t; double v; std::string s; int l; };

    std::vector<std::unique_ptr<Node>> pool;
    std::map<std::string, std::unique_ptr<Func>> funcs;
    std::map<std::string, int> gmap;
    std::vector<std::map<std::string, int>> scopes;
    std::vector<Tok> toks; size_t pos = 0; int nslots = 0; bool inFn = false;
    std::vector<bool> lint, gint;    // which local and global slots were declared int
    Func *pt = nullptr, *wp = nullptr, *fr = nullptr;
    Val* F = nullptr; Val RV;

    Node* mk(Op op, int line) { pool.emplace_back(new Node()); Node* n = pool.back().get(); n->op = op; n->line = line; return n; }
    [[noreturn]] void err(const std::string& msg, int line) { throw std::runtime_error("Line " + std::to_string(line) + ": " + msg); }
    [[noreturn]] void err(const std::string& msg) { err(msg, peek().l); }
    const Tok& peek() const { return toks[pos]; }
    bool is(const char* v) const { return toks[pos].t != 'n' && toks[pos].t != 's' && toks[pos].s == v; }
    bool eat(const char* v) { if (is(v)) { pos++; return true; } return false; }
    void expect(const char* v) { if (!eat(v)) err(std::string("expected \"") + v + "\" but found \"" + peek().s + "\""); }
    std::string ident() { const Tok& t = peek(); if (t.t != 'i') err("expected a name but found \"" + t.s + "\""); pos++; return t.s; }
    static bool isTypeName(const std::string& s) { return s == "float" || s == "int" || s == "double" || s == "bool" || s == "void" || s == "vec2" || s == "vec3" || s == "auto" || s == "PhaseCut"; }
    bool isType() const { size_t p = pos; if (toks[p].t == 'i' && toks[p].s == "const") p++; return toks[p].t == 'i' && isTypeName(toks[p].s) && toks[p + 1].t == 'i'; }
    std::string eatType() { eat("const"); return toks[pos++].s; }
    double num() { double s = 1; if (eat("-")) s = -1; const Tok& t = toks[pos++]; if (t.t != 'n') err("expected a number", t.l); return s * t.v; }

    void tokenize(const std::string& src) {
        size_t i = 0, n = src.size(); int line = 1;
        auto isd = [](char c) { return c >= '0' && c <= '9'; };
        auto isa = [](char c) { return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c == '_'; };
        static const char* two[] = { "++", "--", "&&", "||", "==", "!=", "<=", ">=", "+=", "-=", "*=", "/=" };
        while (i < n) {
            char c = src[i];
            if (c == '\n') { line++; i++; continue; }
            if (c == ' ' || c == '\t' || c == '\r' || c == '\f' || c == '\v') { i++; continue; }
            if ((c == '/' && i + 1 < n && src[i + 1] == '/') || c == '#') { while (i < n && src[i] != '\n') i++; continue; }
            if (c == '/' && i + 1 < n && src[i + 1] == '*') { size_t e = src.find("*/", i + 2); if (e != std::string::npos) { for (size_t k = i; k < e; k++) if (src[k] == '\n') line++; i = e + 2; continue; } }
            if (c == '"') { size_t j = i + 1; while (j < n && src[j] != '"' && src[j] != '\n') { if (src[j] == '\\' && j + 1 < n) j++; j++; } if (j < n && src[j] == '"') { toks.push_back({ 's', 0, "\"", line }); i = j + 1; continue; } err("unexpected \"\"\"", line); }
            if (c == '0' && i + 2 < n && (src[i + 1] == 'x' || src[i + 1] == 'X') && std::isxdigit((unsigned char)src[i + 2])) {
                size_t j = i + 2; while (j < n && std::isxdigit((unsigned char)src[j])) j++;
                toks.push_back({ 'n', (double)std::stoull(src.substr(i + 2, j - i - 2), nullptr, 16), src.substr(i, j - i), line });
                if (j < n && src[j] == 'f') j++;
                i = j; continue;
            }
            if (isd(c) || (c == '.' && i + 1 < n && isd(src[i + 1]))) {
                size_t j = i; while (j < n && isd(src[j])) j++;
                if (j < n && src[j] == '.' && !(j > i && j + 1 < n && src[j + 1] == '.')) { j++; while (j < n && isd(src[j])) j++; }
                if (j < n && (src[j] == 'e' || src[j] == 'E')) { size_t k = j + 1; if (k < n && (src[k] == '+' || src[k] == '-')) k++; if (k < n && isd(src[k])) { while (k < n && isd(src[k])) k++; j = k; } }
                toks.push_back({ 'n', std::stod(src.substr(i, j - i)), src.substr(i, j - i), line });
                if (j < n && src[j] == 'f') j++;
                i = j; continue;
            }
            if (isa(c)) { size_t j = i; while (j < n && (isa(src[j]) || isd(src[j]))) j++; std::string w = src.substr(i, j - i); if (w != "static" && w != "inline") toks.push_back({ 'i', 0, w, line }); i = j; continue; }
            bool done = false;
            if (i + 1 < n) for (const char* t : two) if (src[i] == t[0] && src[i + 1] == t[1]) { toks.push_back({ 'p', 0, t, line }); i += 2; done = true; break; }
            if (done) continue;
            if (c == ':' && i + 1 < n && src[i + 1] == ':') { toks.push_back({ 'p', 0, "::", line }); i += 2; continue; }
            if (c == '.' && i + 1 < n && src[i + 1] == '.') { while (i < n && src[i] == '.') i++; toks.push_back({ 'p', 0, "..", line }); continue; }
            if (std::strchr("-+*/%=<>!?:;,.(){}[]", c)) { toks.push_back({ 'p', 0, std::string(1, c), line }); i++; continue; }
            err(std::string("unexpected \"") + c + "\"", line);
        }
        for (int k = 0; k < 4; k++) toks.push_back({ 'e', 0, "<end>", line });
    }

    // ---- expressions ----
    static int envField(const std::string& n) { static const char* names[] = { "time", "mouseX", "mouseY", "bpm", "beat", "dt", "layer", "copy" }; for (int i = 0; i < 8; i++) if (n == names[i]) return i; return -1; }
    Node* ref(const std::string& name, int line) {
        if (inFn) for (int i = (int)scopes.size() - 1; i >= 0; i--) { auto it = scopes[i].find(name); if (it != scopes[i].end()) { Node* n = mk(LOCAL, line); n->slot = it->second; n->intv = it->second < (int)lint.size() && lint[it->second]; return n; } }
        auto g = gmap.find(name); if (g != gmap.end()) { Node* n = mk(GLOBAL, line); n->slot = g->second; n->intv = g->second < (int)gint.size() && gint[g->second]; return n; }
        auto ph = pmap.find(name); if (ph != pmap.end()) { Node* n = mk(PHASOR, line); n->slot = ph->second; return n; }
        if (name == "PI" || name == "pi" || name == "M_PI") { Node* n = mk(NUM, line); n->num = M_PI; return n; }
        if (name == "TAU" || name == "two_pi" || name == "TWO_PI" || name == "M_TWO_PI") { Node* n = mk(NUM, line); n->num = 2 * M_PI; return n; }
        if (name == "half_pi" || name == "HALF_PI") { Node* n = mk(NUM, line); n->num = M_PI / 2; return n; }
        if (name == "FOUR_PI") { Node* n = mk(NUM, line); n->num = M_PI * 4; return n; }
        if (name == "DEG_TO_RAD") { Node* n = mk(NUM, line); n->num = M_PI / 180; return n; }
        if (name == "RAD_TO_DEG") { Node* n = mk(NUM, line); n->num = 180 / M_PI; return n; }
        if (name == "FLT_EPSILON") { Node* n = mk(NUM, line); n->num = 1.1920929e-7; return n; }
        int e = envField(name); if (e >= 0) { Node* n = mk(ENVF, line); n->k = e; return n; }
        err("unknown name \"" + name + "\"", line);
    }
    static bool settable(const Node* n) { return n->op == LOCAL || n->op == GLOBAL || n->op == PHASOR; }
    static int builtin(const std::string& n) {
        static const char* names[] = { "sin", "cos", "tan", "asin", "acos", "atan", "atan2", "abs", "floor", "ceil", "round", "sqrt", "pow", "exp", "log", "min", "max", "sign", "rand",
            "fmod", "fract", "clamp", "mix", "step", "smoothstep", "length", "noise", "hash", "mod", "tri", "ease", "dot", "normalize", "rot", "rotx", "roty", "vec2", "vec3", "int", "float",
            "mod1", "map", "scale_lin", "scale_to_unit", "scale_from_unit", "randf", "blend", "circle", "polygon", "triangle", "square", "rectangle", "cut_equal", "cut_weights", "input", "beatgrid",
            "trace", "trace_expr", "MIN", "MAX", "ABS", "CLAMP", "exp2", "log2", "log10", "sinh", "cosh", "tanh", "cbrt", "sindg", "cosdg", "tandg",
            "#mod", "#rand", "shape", "shapegap", "shapes", "layerpos", "mask" };
        for (int i = 0; i < 79; i++) { if (n == names[i]) return i; }
        return -1;
    }
    Node* call(const std::string& name, std::vector<Node*>& args, int line) {
        if (name == "globals") return mk(ENVOBJ, line);
        if (name == "vec3::zero" || name == "vec3::one") { Node* v = mk(VEC, line); for (int i = 0; i < 3; i++) { Node* c = mk(NUM, line); c->num = name == "vec3::one" ? 1 : 0; v->list.push_back(c); } return v; }
        if (name == "level") { if (args.size() != 1) err("\"level\" takes 1 argument: the layer number 1 to 4", line); Node* n = mk(LEVEL, line); n->a = args[0]; return n; }
        auto f = funcs.find(name);
        if (f != funcs.end()) {
            if ((int)args.size() != f->second->np) err("\"" + name + "\" takes " + std::to_string(f->second->np) + " argument(s)", line);
            Node* n = mk(CALLFN, line); n->fn = f->second.get(); n->list = args; return n;
        }
        int b = builtin(name); if (b < 0) err("unknown function \"" + name + "\"", line);
        if (args.size() > 9) err("too many arguments for \"" + name + "\"", line);
        if (osci && name == "mod") b = 72; else if (osci && name == "rand") b = 73;   // in the OsciStudio style mod truncates and rand gives a whole number
        Node* n = mk(CALLB, line); n->k = b; n->argc = (int)args.size(); n->list = args; return n;
    }
    Node* primary() {
        const Tok t = toks[pos++];
        if (t.t == 'n') { Node* n = mk(NUM, t.l); n->num = t.v; return n; }
        if (t.t == 's') { Node* n = mk(NUM, t.l); n->num = 0; return n; }
        if (t.t == 'p' && t.s == "(") { Node* e = assign(); expect(")"); return e; }
        if (t.t == 'p' && t.s == "{") { pos--; return braces(); }
        if (t.t != 'i') err("unexpected \"" + t.s + "\"", t.l);
        if (is("::")) { pos++; std::string full = t.s + "::" + ident(); if (is("(")) { pos++; std::vector<Node*> args; if (!is(")")) do args.push_back(assign()); while (eat(",")); expect(")"); return call(full, args, t.l); } return ref(full, t.l); }
        if (t.s == "true") { Node* n = mk(NUM, t.l); n->num = 1; return n; }
        if (t.s == "false") { Node* n = mk(NUM, t.l); n->num = 0; return n; }
        if (is("(")) { pos++; std::vector<Node*> args; if (!is(")")) do args.push_back(assign()); while (eat(",")); expect(")"); return call(t.s, args, t.l); }
        Node* r = ref(t.s, t.l);
        if (is("++") || is("--")) { int d = toks[pos++].s == "++" ? 1 : -1; if (!settable(r)) err("cannot change \"" + t.s + "\"", t.l); Node* n = mk(POSTINC, t.l); n->a = r; n->k = d; return n; }
        return r;
    }
    // { a, b, c } written where a value is expected makes a vector
    Node* braces() {
        int line = peek().l; expect("{"); Node* v = mk(VEC, line); if (!is("}")) do v->list.push_back(assign()); while (eat(","));
        expect("}"); if (v->list.size() > 3) err("a vector has at most three values"); return v;
    }
    static int method(const std::string& n) {
        static const char* names[] = { "length", "lengthSquared", "distance", "squareDistance", "dot", "getNormalized", "normalize", "getCrossed", "cross", "getScaled", "scale", "getLimited", "limit",
            "getRotated", "rotate", "getRotatedRad", "rotateRad", "getInterpolated", "interpolate", "getMiddle", "middle", "set" };
        for (int i = 0; i < 22; i++) if (n == names[i]) return i;
        return -1;
    }
    static bool mutates(int k) { return k == 6 || k == 8 || k == 10 || k == 12 || k == 14 || k == 16 || k == 18 || k == 20 || k == 21; }
    static int oenvField(const std::string& n) {
        static const char* names[] = { "time", "prevtime", "bpm", "sampleRate", "sampleRateInv", "mouseX", "mouseY", "beat", "dt", "layer", "copy", "mousePressed", "keyPressed", "keyCode", "keyCodeLower" };
        for (int i = 0; i < 15; i++) if (n == names[i]) return i;
        return -1;
    }
    static int phField(const std::string& n) { return n == "t" ? 0 : n == "freq" ? 1 : n == "didReset" ? 2 : n == "oneShot" ? 3 : -1; }
    Node* postfix() {
        Node* e = primary();
        for (;;) {
            if (is("[")) { int line = peek().l; pos++; Node* m = mk(INDEX, line); m->a = e; m->b = assign(); expect("]"); e = m; continue; }
            if (!is(".")) return e;
            int line = peek().l; pos++; std::string n = ident();
            if (e->op == PHASOR) {
                // an oscillator declared with PHASOR(name)
                if (is("(")) {
                    pos++; Node* a = is(")") ? nullptr : assign(); expect(")");
                    int k = n == "reset" ? 0 : n == "setFreq" ? 1 : n == "setPeriod" ? 2 : n == "setPitch" ? 3 : (n == "setRange" || n == "setDefaultValue" || n == "setLabel" || n == "setVisible" || n == "setColor") ? 4 : -1;
                    if (k < 0) err("a PHASOR has no \"" + n + "\"", line);
                    Node* m = mk(PHMETH, line); m->slot = e->slot; m->k = k; m->a = a; e = m;
                } else { int k = phField(n); if (k < 0) err("a PHASOR has no \"" + n + "\"", line); Node* m = mk(PHFIELD, line); m->slot = e->slot; m->k = k; e = m; }
                continue;
            }
            if (is("(")) {
                int k = method(n); if (k < 0) err("unknown method \"" + n + "\"", line);
                pos++; Node* m = mk(METHOD, line); m->a = e; m->k = k; if (!is(")")) do m->list.push_back(assign()); while (eat(",")); expect(")");
                if (m->list.size() > 4) err("too many arguments for \"" + n + "\"", line);
                m->argc = (int)m->list.size(); m->b = mutates(k) && (e->op == LOCAL || e->op == GLOBAL) ? e : nullptr; e = m; continue;
            }
            // fields: x y z, and for a phase cut idx (which piece), t (how far through it), N (how many) and w
            Node* m = mk(MEMBER, line); m->a = e;
            m->k = n == "x" || n == "idx" ? 0 : n == "y" || n == "t" ? 1 : n == "z" || n == "N" ? 2 : n == "w" ? 3 : -1;
            m->slot = osci ? oenvField(n) : envField(n); e = m;
        }
    }
    Node* unary() {
        int line = peek().l;
        if (is("(") && toks[pos + 1].t == 'i' && toks[pos + 2].t == 'p' && toks[pos + 2].s == ")" && (toks[pos + 1].s == "int" || toks[pos + 1].s == "float" || toks[pos + 1].s == "double" || toks[pos + 1].s == "bool")) {
            const std::string ty = toks[pos + 1].s; pos += 3; Node* e = unary();
            if (ty != "int" && ty != "bool") return e;
            Node* n = mk(CAST, line); n->a = e; n->k = ty == "int" ? 0 : 1; return n;
        }
        if (eat("-")) { Node* n = mk(NEG, line); n->a = unary(); return n; }
        if (eat("+")) return unary();
        if (eat("!")) { Node* n = mk(NOT, line); n->a = unary(); return n; }
        if (is("++") || is("--")) { int d = toks[pos++].s == "++" ? 1 : -1; const Tok t = peek(); Node* r = ref(ident(), t.l); if (!settable(r)) err("cannot change \"" + t.s + "\"", t.l); Node* n = mk(PREINC, line); n->a = r; n->k = d; return n; }
        return postfix();
    }
    static int bp(const Tok& t) {
        if (t.t != 'p') return 0; const std::string& s = t.s;
        if (s == "||") return 1; if (s == "&&") return 2; if (s == "==" || s == "!=") return 3; if (s == "<" || s == ">" || s == "<=" || s == ">=") return 4;
        if (s == "+" || s == "-") return 5; if (s == "*" || s == "/" || s == "%") return 6; return 0;
    }
    static int opk(const std::string& s) { static const char* o[] = { "+", "-", "*", "/", "%", "<", ">", "<=", ">=", "==", "!=" }; for (int i = 0; i < 11; i++) if (s == o[i]) return i; return -1; }
    Node* binary(int minbp) {
        Node* l = unary();
        for (;;) {
            const Tok t = peek(); int p = bp(t);
            if (!p || p < minbp) return l;
            pos++; Node* r = binary(p + 1);
            Node* n = mk(t.s == "&&" ? AND : t.s == "||" ? OR : p >= 5 ? BIN : CMP, t.l); n->a = l; n->b = r; n->k = opk(t.s); l = n;
        }
    }
    Node* assign() {
        const Tok t = peek(); const Tok& n = toks[pos + 1];
        if (t.t == 'i' && pmap.count(t.s) && n.t == 'p' && n.s == "." && toks[pos + 2].t == 'i' && phField(toks[pos + 2].s) >= 0 && toks[pos + 3].t == 'p' && toks[pos + 3].s == "=") {
            Node* a = mk(PHSET, t.l); a->slot = pmap[t.s]; a->k = phField(toks[pos + 2].s); pos += 4; a->a = assign(); return a;
        }
        if (t.t == 'i' && n.t == 'p') {
            int comp = -1, adv = 2; const Tok* opTok = &n; const Tok& c = toks[pos + 2];
            if (n.s == "." && c.t == 'i' && c.s.size() == 1 && (c.s[0] == 'x' || c.s[0] == 'y' || c.s[0] == 'z') && toks[pos + 3].t == 'p') { comp = c.s[0] - 'x'; opTok = &toks[pos + 3]; adv = 4; }
            const std::string op = opTok->s;
            if (op == "=" || op == "+=" || op == "-=" || op == "*=" || op == "/=") {
                pos += adv;
                Node* rhs = assign(); Node* r = ref(t.s, t.l);
                if (!settable(r)) err("cannot assign to \"" + t.s + "\"", t.l);
                Node* a = mk(comp >= 0 ? ASSIGNC : ASSIGN, t.l); a->a = r; a->b = rhs; a->slot = comp; a->k = op == "=" ? -1 : opk(op.substr(0, 1));
                return a;
            }
        }
        Node* cnd = binary(1);
        if (eat("?")) { Node* n = mk(TERN, t.l); n->a = cnd; n->b = assign(); expect(":"); n->c = assign(); return n; }
        return cnd;
    }
    // ---- statements ----
    Node* decl(bool global) {
        int line = peek().l; const std::string ty = eatType(); const bool isInt = ty == "int"; const int dim = ty == "vec2" ? 2 : ty == "vec3" || ty == "PhaseCut" ? 3 : 0;
        Node* seq = mk(SEQ, line);
        do {
            std::string name = ident(); Node* d = mk(DECL, line); d->global = global; d->intv = isInt; d->dim = dim;
            if (global) { d->slot = (int)G.size(); G.push_back(Val()); gmap[name] = d->slot; gint.resize(G.size(), false); gint[d->slot] = isInt; }
            else { d->slot = nslots++; scopes.back()[name] = d->slot; lint.resize(nslots, false); lint[d->slot] = isInt; }
            if (eat("=")) d->a = assign();
            else if (is("{")) { if (dim) d->a = braces(); else { pos++; d->a = is("}") ? nullptr : assign(); expect("}"); } }
            else if (is("(")) {
                pos++; std::vector<Node*> xs; if (!is(")")) do xs.push_back(assign()); while (eat(",")); expect(")");
                if (dim) { Node* c = mk(CTOR, line); c->dim = dim; c->list = xs; d->a = c; } else d->a = xs.empty() ? nullptr : xs[0];
            }
            else d->a = nullptr;
            seq->list.push_back(d);
        } while (eat(","));
        expect(";");
        return seq;
    }
    Node* block() { Node* s = mk(SEQ, peek().l); while (!is("}")) { if (peek().t == 'e') err("missing \"}\""); s->list.push_back(stmt()); } pos++; return s; }
    Node* stmt() {
        int line = peek().l;
        if (eat("{")) { scopes.emplace_back(); Node* b = block(); scopes.pop_back(); return b; }
        if (isType()) return decl(false);
        if (eat("if")) { expect("("); Node* n = mk(IF, line); n->a = assign(); expect(")"); n->b = stmt(); n->c = eat("else") ? stmt() : nullptr; return n; }
        if (eat("while")) { expect("("); Node* n = mk(WHILE, line); n->a = assign(); expect(")"); n->b = stmt(); return n; }
        if (eat("for")) {
            expect("("); scopes.emplace_back(); Node* n = mk(FOR, line);
            if (!eat(";")) { if (isType()) n->a = decl(false); else { Node* e = mk(EXPR, line); e->a = assign(); expect(";"); n->a = e; } }
            n->b = is(";") ? nullptr : assign(); expect(";");
            n->c = is(")") ? nullptr : assign(); expect(")");
            n->d = stmt(); scopes.pop_back(); return n;
        }
        if (eat("return")) { Node* n = mk(RET, line); n->a = is(";") ? nullptr : assign(); expect(";"); return n; }
        Node* e = mk(EXPR, line); e->a = assign(); expect(";"); return e;
    }
    int addSlider(const std::string& name, double a, double b, double d, int line, int kind = 0) {
        if (sliders.size() >= 16) err("at most 16 sliders per script", line);
        if (!(b > a)) b = a + 1;
        d = d < a ? a : d > b ? b : d;
        int g = (int)G.size(); G.push_back(Val(d)); gmap[name] = g; if (kind == 1) { gint.resize(G.size(), false); gint[g] = true; }
        sliders.push_back({ name, a, b, d, g, kind });
        return (int)sliders.size() - 1;
    }
    // SLIDER(name), SLIDER(name, min..max), SLIDER_INT, TOGGLE and PHASOR, each optionally followed by .setRange(a, b) and .setDefaultValue(v)
    void declare(const std::string& kw, int line) {
        pos++; expect("("); std::string name = ident(); double a = 0, b = 1, d = 0; bool hasD = false, uid = false;
        if (eat(",")) { if (peek().t == 's') { pos++; uid = true; } else { a = num(); if (eat("..")) b = num(); else if (eat(",")) { b = num(); if (eat(",")) { d = num(); hasD = true; } } else { d = a; hasD = true; a = std::min(0.0, d); b = std::max(1.0, d); } } }
        expect(")");
        while (eat(".")) {
            std::string m = ident(); expect("("); std::vector<double> xs;
            if (!is(")")) do { if (peek().t == 's') pos++; else xs.push_back(num()); } while (eat(","));
            expect(")");
            if (m == "setRange" && xs.size() >= 2) { a = xs[0]; b = xs[1]; } else if (m == "setDefaultValue" && xs.size() >= 1) { d = xs[0]; hasD = true; }
        }
        eat(";");
        if (kw == "PHASOR") {
            if (!uid && a == 0 && b == 1 && !hasD) { b = 20; d = 1; hasD = true; }
            Phasor ph; ph.si = addSlider(name + "_freq", a, b, hasD ? d : std::min(b, std::max(a, 1.0)), line, 0);
            pmap[name] = (int)phasors.size(); phasors.push_back(ph); PT.push_back(Val(0.0)); return;
        }
        if (kw == "TOGGLE") { addSlider(name, 0, 1, hasD && d != 0 ? 1 : 0, line, 2); return; }
        if (kw == "SLIDER_INT") { addSlider(name, a, b, hasD ? d : a, line, 1); return; }
        addSlider(name, a, b, hasD ? d : (a + b) / 2, line, 0);
    }
    void parse(const std::string& src) {
        tokenize(src);
        { bool g = false, pw = false; for (size_t i = 0; i + 1 < toks.size(); i++) if (toks[i].t == 'i' && toks[i + 1].t == 'p' && toks[i + 1].s == "(") { if (toks[i].s == "gen") g = true; else if (toks[i].s == "point" || toks[i].s == "warp") pw = true; } osci = g && !pw; }
        const char* pre[] = { "pen", "fade", "dotted", "copies" };
        for (int i = 0; i < 4; i++) { gmap[pre[i]] = i; G.push_back(Val(i == 2 ? 0.0 : 1.0)); }
        std::vector<Node*> inits; Func* su = nullptr;
        while (peek().t != 'e') {
            const Tok t = peek();
            if (t.s == "slider" && t.t != 'n' && toks[pos + 1].t == 'i') {
                pos++; std::string name = ident(); expect("("); double a = num(); expect(","); double b = num(); double d = eat(",") ? num() : (a + b) / 2; expect(")"); expect(";");
                addSlider(name, a, b, d, t.l); continue;
            }
            const bool par = toks[pos + 1].t == 'p' && toks[pos + 1].s == "(";
            if (t.t == 'i' && par && (t.s == "SLIDER" || t.s == "SLIDER_INT" || t.s == "TOGGLE" || t.s == "PHASOR")) { declare(t.s, t.l); continue; }
            if (t.t == 'i' && par && t.s == "SLIDER_EXT" && toks[pos + 3].t == 'p' && toks[pos + 3].s == "," && toks[pos + 4].t == 's') { declare("SLIDER", t.l); continue; }
            if (t.t == 'i' && par && (t.s == "ADSR" || t.s == "MIDINOTE" || t.s == "SHAPECALL" || t.s == "WAVEFILE" || t.s == "INPUTCALL")) err(t.s + " is not available in Vektur Sonic. Use the layer envelope, notes and objects instead.", t.l);
            if (t.s == "SLIDER_EXT" && t.t != 'n') {
                pos++; expect("("); std::string name = ident(); std::vector<double> xs; while (eat(",")) xs.push_back(num()); expect(")"); eat(";");
                if (xs.empty()) addSlider(name, 0, 1, 0.5, t.l); else if (xs.size() == 1) addSlider(name, std::min(0.0, xs[0]), std::max(1.0, xs[0]), xs[0], t.l);
                else if (xs.size() == 2) addSlider(name, xs[0], xs[1], (xs[0] + xs[1]) / 2, t.l); else addSlider(name, xs[0], xs[1], xs[2], t.l);
                continue;
            }
            if (!isType()) err("expected a declaration such as \"vec2 point(float t) { ... }\"");
            const size_t po = pos + (t.s == "const" ? 3 : 2); const Tok& pa = toks[po + 1];
            // "vec3 v(1, 2, 3);" is a variable, "vec3 f(float t)" is a function
            if (toks[po].s == "(" && toks[po].t == 'p' && ((pa.t == 'p' && pa.s == ")") || (pa.t == 'i' && (isTypeName(pa.s) || pa.s == "const") && toks[po + 2].t == 'i'))) {
                eatType(); std::string name = ident(); expect("(");
                scopes.clear(); scopes.emplace_back(); nslots = 0; inFn = true; lint.clear(); std::vector<bool> ip;
                if (!is(")")) do { if (!isType()) err("expected a parameter type"); const bool pi = eatType() == "int"; ip.push_back(pi); lint.resize(nslots + 1, false); lint[nslots] = pi; scopes[0][ident()] = nslots++; } while (eat(","));
                expect(")"); expect("{");
                Func* fn = new Func(); fn->np = nslots; fn->ip = ip; funcs[name].reset(fn);
                fn->body = block(); fn->frame.assign(nslots, Val());
                scopes.clear(); inFn = false;
            } else inits.push_back(decl(true));
        }
        auto get = [&](const char* n) -> Func* { auto it = funcs.find(n); return it == funcs.end() ? nullptr : it->second.get(); };
        unit = !get("point") && get("gen"); pt = get("point"); if (!pt) pt = get("gen"); wp = get("warp"); fr = get("frame"); if (!fr) fr = get("update"); su = get("setup");
        if (pt && pt->np != 1) throw std::runtime_error("point takes one argument: vec2 point(float t)");
        if (wp && wp->np != 2) throw std::runtime_error("warp takes two arguments: vec3 warp(vec3 p, float u)");
        if (!pt && !wp) throw std::runtime_error("Define vec2 point(float t) to draw a shape (or vec3 gen(float t), with t from 0 to 1), or vec3 warp(vec3 p, float u) to change the layer's object.");
        hasPoint = pt != nullptr; hasWarp = wp != nullptr;
        for (Node* d : inits) ex(d);
        if (su && su->np == 0) { F = su->frame.data(); ex(su->body); }
        if (failed) { std::string m = error; failed = false; throw std::runtime_error(m); }
    }

    // ---- evaluation (no allocation) ----
    static double bin(int k, double a, double b) {
        switch (k) { case 0: return a + b; case 1: return a - b; case 2: return a * b; case 3: return a / b; case 4: return std::fmod(a, b);
            case 5: return a < b; case 6: return a > b; case 7: return a <= b; case 8: return a >= b; case 9: return a == b; default: return a != b; }
    }
    static Val vop(int k, const Val& a, const Val& b) {
        if (a.n == 0 && b.n == 0) return Val(bin(k, a.x, b.x));
        Val r;
        if (a.n == 0) { r.n = b.n; for (int i = 0; i < b.n; i++) r.set(i, bin(k, a.x, b.at(i))); }
        else if (b.n == 0) { r.n = a.n; for (int i = 0; i < a.n; i++) r.set(i, bin(k, a.at(i), b.x)); }
        else { r.n = a.n; for (int i = 0; i < a.n; i++) r.set(i, bin(k, a.at(i), i < b.n ? b.at(i) : 0)); }
        return r;
    }
    static double hfn(double n) { double s = std::sin(n * 127.1) * 43758.5453; return s - std::floor(s); }
    static double cl(double x, double a, double b) { return x < a ? a : x > b ? b : x; }
    double rnd() { rs ^= rs << 13; rs ^= rs >> 7; rs ^= rs << 17; return (double)(rs >> 11) / 9007199254740992.0; }
    unsigned long long rs = 0x9E3779B97F4A7C15ULL;
    static Val to3(const Val& v) { return v.n == 0 ? Val(v.x, v.x, v.x) : v.n == 2 ? Val(v.x, v.y, 0.0) : v; }
    static double len3(const Val& a) { return std::sqrt(a.x * a.x + a.y * a.y + a.z * a.z); }
    static Val norm3(const Val& v) { Val a = to3(v); double l = len3(a); return l > 0 ? Val(a.x / l, a.y / l, a.z / l) : a; }
    static Val rotAxis(const Val& v, double ang, const Val* ax) {
        Val a = to3(v), k = ax ? to3(*ax) : Val(0.0, 0.0, 1.0); double l = len3(k); if (l == 0 || std::isnan(l)) l = 1; k.x /= l; k.y /= l; k.z /= l;
        const double c = std::cos(ang), s = std::sin(ang), d = k.x * a.x + k.y * a.y + k.z * a.z;
        return Val(a.x * c + (k.y * a.z - k.z * a.y) * s + k.x * d * (1 - c), a.y * c + (k.z * a.x - k.x * a.z) * s + k.y * d * (1 - c), a.z * c + (k.x * a.y - k.y * a.x) * s + k.z * d * (1 - c));
    }
    static Val rotAny(const Val& v, int argc, const Val* A, double k) {
        if (argc == 3) { const Val X(1.0, 0.0, 0.0), Y(0.0, 1.0, 0.0), Z(0.0, 0.0, 1.0); return rotAxis(rotAxis(rotAxis(v, A[0].x * k, &X), A[1].x * k, &Y), A[2].x * k, &Z); }
        return rotAxis(v, argc > 0 ? A[0].x * k : NAN, argc > 1 ? &A[1] : nullptr);
    }
    static Val lerp3(const Val& v, const Val& p, double t) { Val a = to3(v), b = to3(p); return Val(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); }
    static Val callM(int k, const Val& v, int argc, const Val* A) {
        const Val a = to3(v), b = to3(A[0]);
        switch (k) {
            case 0: return len3(a); case 1: return a.x * a.x + a.y * a.y + a.z * a.z;
            case 2: return len3(Val(a.x - b.x, a.y - b.y, a.z - b.z)); case 3: { Val d(a.x - b.x, a.y - b.y, a.z - b.z); return d.x * d.x + d.y * d.y + d.z * d.z; }
            case 4: return a.x * b.x + a.y * b.y + a.z * b.z;
            case 5: case 6: return norm3(v);
            case 7: case 8: return Val(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
            case 9: case 10: { Val n = norm3(v); return Val(n.x * A[0].x, n.y * A[0].x, n.z * A[0].x); }
            case 11: case 12: { double l = len3(a), mx = A[0].x; return l > mx && l > 0 ? Val(a.x / l * mx, a.y / l * mx, a.z / l * mx) : a; }
            case 13: case 14: return rotAny(v, argc, A, M_PI / 180);
            case 15: case 16: return rotAny(v, argc, A, 1);
            case 17: case 18: return lerp3(v, A[0], A[1].x);
            case 19: case 20: return lerp3(v, A[0], 0.5);
            default: return A[0].n != 0 ? b : argc < 2 ? Val(A[0].x, A[0].x, A[0].x) : Val(A[0].x, A[1].x, argc < 3 ? 0.0 : A[2].x);
        }
    }
    static double mapf(double v, double a, double b, double c, double d, bool cf) { double r = a == b ? c : c + (v - a) / (b - a) * (d - c); if (cf) { const double lo = std::min(c, d), hi = std::max(c, d); r = r < lo ? lo : r > hi ? hi : r; } return r; }
    static Val poly(double t, double nn, int argc, double size) {
        double tn = std::trunc(nn); if (std::isnan(tn) || tn == 0) tn = 3; const int n = (int)std::max(3.0, tn); const double sz = argc < 3 ? 1 : size, k = (t - std::floor(t)) * n;
        const int i = std::min(n - 1, (int)std::floor(k)); const double f = k - i, a0 = (double)i / n * 2 * M_PI, a1 = (double)(i + 1) / n * 2 * M_PI;
        return Val(sz * (std::cos(a0) + (std::cos(a1) - std::cos(a0)) * f), sz * (std::sin(a0) + (std::sin(a1) - std::sin(a0)) * f), 0.0);
    }
    static Val samp(const float* t, int n, double a) {
        if (!n || !t) return Val(0.0, 0.0, 0.0);
        const double f = (a - std::floor(a)) * n; const int i0 = std::min(n - 1, (int)std::floor(f)), i1 = i0 + 1 >= n ? 0 : i0 + 1; const double r = f - i0; const float *p = t + i0 * 4, *q = t + i1 * 4;
        return Val(p[0] + (q[0] - p[0]) * r, p[1] + (q[1] - p[1]) * r, p[2] + (q[2] - p[2]) * r);
    }
    Val callB(int k, int argc, const Val* A) {
        const double a = A[0].x, b = A[1].x, c = A[2].x;
        switch (k) {
            case 0: return std::sin(a); case 1: return std::cos(a); case 2: return std::tan(a); case 3: return std::asin(a); case 4: return std::acos(a); case 5: return std::atan(a);
            case 6: return std::atan2(a, b); case 7: return std::fabs(a); case 8: return std::floor(a); case 9: return std::ceil(a); case 10: return std::floor(a + 0.5); case 11: return std::sqrt(a);
            case 12: return std::pow(a, b); case 13: return std::exp(a); case 14: return std::log(a);
            case 15: { double m = INFINITY; for (int i = 0; i < argc; i++) { if (std::isnan(A[i].x)) return NAN; if (A[i].x < m) m = A[i].x; } return m; }
            case 16: { double m = -INFINITY; for (int i = 0; i < argc; i++) { if (std::isnan(A[i].x)) return NAN; if (A[i].x > m) m = A[i].x; } return m; }
            case 17: return std::isnan(a) ? NAN : a > 0 ? 1.0 : a < 0 ? -1.0 : a;
            case 18: return rnd();
            case 19: return std::fmod(a, b); case 20: return a - std::floor(a); case 21: return cl(a, b, c); case 22: return a + (b - a) * c; case 23: return (double)(b >= a);
            case 24: { double x = cl((c - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
            case 25: return A[0].n == 0 ? std::fabs(a) : A[0].n == 2 ? std::hypot(A[0].x, A[0].y) : std::sqrt(A[0].x * A[0].x + A[0].y * A[0].y + A[0].z * A[0].z);
            case 26: { double i = std::floor(a), f = a - i; return hfn(i) + (hfn(i + 1) - hfn(i)) * f * f * (3 - 2 * f); }
            case 27: { double v = std::sin(a * 127.1 + 311.7) * 43758.5453; return v - std::floor(v); }
            case 28: return a - b * std::floor(a / b);
            case 29: { if (argc < 2) return 1 - std::fabs(2 * (a - std::floor(a)) - 1); const double p = a - std::floor(a); return b <= 0 ? 1 - p : b >= 1 ? p : p < b ? p / b : (1 - p) / (1 - b); }
            case 30: { double x = cl(a, 0, 1); return x * x * (3 - 2 * x); }
            case 31: return A[0].x * A[1].x + A[0].y * A[1].y + (A[0].n > 2 ? A[0].z : 0) * (A[1].n > 2 ? A[1].z : 0);
            case 32: { const Val& v = A[0]; double l = v.n == 2 ? std::hypot(v.x, v.y) : std::sqrt(v.x * v.x + v.y * v.y + v.z * v.z); if (l == 0 || std::isnan(l)) l = 1; Val r = v; r.x /= l; r.y /= l; r.z /= l; return r; }
            case 33: { const Val& v = A[0]; double cs = std::cos(b), sn = std::sin(b); return v.n > 2 ? Val(v.x * cs - v.y * sn, v.x * sn + v.y * cs, v.z) : Val(v.x * cs - v.y * sn, v.x * sn + v.y * cs); }
            case 34: { const Val& v = A[0]; double cs = std::cos(b), sn = std::sin(b), z = v.n > 2 ? v.z : 0; return Val(v.x, v.y * cs - z * sn, v.y * sn + z * cs); }
            case 35: { const Val& v = A[0]; double cs = std::cos(b), sn = std::sin(b), z = v.n > 2 ? v.z : 0; return Val(v.x * cs + z * sn, v.y, -v.x * sn + z * cs); }
            case 36: return Val(a, argc < 2 ? a : b);
            case 37: return Val(a, argc < 2 ? a : b, argc < 3 ? (argc < 2 ? a : 0) : c);
            case 38: return std::trunc(a);
            case 39: return a;
            case 40: return a - std::trunc(a);
            case 41: case 42: return mapf(a, b, c, A[3].x, A[4].x, argc > 5 && A[5].x != 0);
            case 43: return mapf(a, b, c, 0, 1, argc > 3 && A[3].x != 0);
            case 44: return mapf(a, 0, 1, b, c, argc > 3 && A[3].x != 0);
            case 45: return argc < 1 ? rnd() : argc < 2 ? rnd() * a : a + rnd() * (b - a);
            case 46: { if (A[1].n == 0 && A[2].n == 0) return b * (1 - a) + c * a; return vop(0, vop(2, A[1], Val(1 - a)), vop(2, A[2], Val(a))); }
            case 47: return Val(std::cos(2 * M_PI * a), std::sin(2 * M_PI * a), 0.0);
            case 48: return poly(a, b, argc, c);
            case 49: return poly(a, 3, argc < 2 ? 0 : 3, b);
            case 50: return poly(a, 4, argc < 2 ? 0 : 3, b);
            case 51: {
                const double hw = (argc < 2 ? 1 : b) / 2, hh = (argc < 3 ? 1 : c) / 2, q = (a - std::floor(a)) * 4; const int i = std::min(3, (int)std::floor(q)); const double f = q - i;
                const double X[5] = { hw, -hw, -hw, hw, hw }, Y[5] = { hh, hh, -hh, -hh, hh }; return Val(X[i] + (X[i + 1] - X[i]) * f, Y[i] + (Y[i + 1] - Y[i]) * f, 0.0);
            }
            case 52: { double tn = std::trunc(b); if (std::isnan(tn) || tn == 0) tn = 1; const double n = std::max(1.0, tn), x = (a - std::floor(a)) * n, i = std::min(n - 1, std::floor(x)); return Val(i, x - i, n); }
            case 53: {
                const int nw = argc - 1; double tot = 0; for (int i = 1; i < argc; i++) tot += A[i].x > 0 ? A[i].x : 0;
                if (!(tot > 0)) return Val(0.0, a - std::floor(a), (double)std::max(1, nw));
                double x = (a - std::floor(a)) * tot;
                for (int i = 0; i < nw; i++) { const double wi = A[i + 1].x > 0 ? A[i + 1].x : 0; if (wi > 0 && (x < wi || i == nw - 1)) return Val((double)i, std::min(1.0, x / wi), (double)nw); x -= wi; }
                return Val((double)(nw - 1), 1.0, (double)nw);
            }
            case 54: return samp(env.base, env.bn, a);
            case 74: { const double k = std::trunc(a); return k <= 0 ? samp(env.base, env.bn, b) : k <= 4 ? samp(env.xt[(int)k - 1], env.xn[(int)k - 1], b) : Val(0.0, 0.0, 0.0); }
            case 75: {
                const double k = std::trunc(a); const float* t = k <= 0 ? env.base : k <= 4 ? env.xt[(int)k - 1] : nullptr; const int n = k <= 0 ? env.bn : k <= 4 ? env.xn[(int)k - 1] : 0;
                if (!n || !t) return 0.0; const double f = (b - std::floor(b)) * n; const int i0 = std::min(n - 1, (int)std::floor(f)), i1 = i0 + 1 >= n ? 0 : i0 + 1; return t[i1 * 4 + 3] > 0.5f ? 1.0 : 0.0;
            }
            case 76: { int c = 0; for (int i = 0; i < 4; i++) if (env.xn[i] > 0) c++; return (double)c; }
            case 77: return Val(env.tx, env.ty, env.tz);
            case 78: {   // mask(target, keep outside, onto edge, show): makes this layer a mask
                const double v = argc > 0 ? std::floor(a + 0.5) : NAN;
                env.mkT = (v >= 0 && v <= 5) || (v >= 8 && v <= 23) ? (int)v : -1; env.mkI = argc > 1 && b != 0 && !std::isnan(b) ? 1 : 0; env.mkE = argc > 2 && c != 0 && !std::isnan(c) ? 1 : 0;
                env.mkS = argc < 4 || (A[3].x != 0 && !std::isnan(A[3].x)) ? 1 : 0; return 0.0;
            }
            case 55: {
                const double sub = argc < 2 ? 1 : b, x = std::trunc(env.gp * sub / a), y = std::trunc(env.gt * sub / a), which = argc < 3 ? 0 : c;
                return (double)(x != y && (which == 0 || std::isnan(which) || which == 1 + std::fmod(std::fmod(y, sub) + sub, sub)));
            }
            case 56: case 57: return 0.0;
            case 58: return std::isnan(a) || std::isnan(b) ? NAN : std::min(a, b); case 59: return std::isnan(a) || std::isnan(b) ? NAN : std::max(a, b); case 60: return std::fabs(a); case 61: return cl(a, b, c);
            case 62: return std::pow(2.0, a); case 63: return std::log2(a); case 64: return std::log10(a); case 65: return std::sinh(a); case 66: return std::cosh(a); case 67: return std::tanh(a); case 68: return std::cbrt(a);
            case 69: return std::sin(a * M_PI / 180); case 70: return std::cos(a * M_PI / 180); case 71: return std::tan(a * M_PI / 180);
            case 72: return b == 0 ? 0.0 : std::fmod(a, b);
            case 73: return std::floor(rnd() * (argc < 1 ? 32768 : a));
            default: return a;
        }
    }
    Val& var(const Node* n) { return n->op == LOCAL ? F[n->slot] : n->op == PHASOR ? PT[n->slot] : G[n->slot]; }
    double oenvGet(int k) const {
        switch (k) { case 0: return env.gt; case 1: return env.gp; case 2: return env.bpm; case 3: return env.sr; case 4: return 1 / env.sr; case 5: return env.mouseX * 2 - 1; case 6: return env.mouseY * 2 - 1;
            case 7: return env.beat; case 8: return env.dt; case 9: return env.layer; case 10: return env.copy; default: return 0; }
    }
    double& phf(int slot, int k) { Phasor& p = phasors[slot]; return k == 0 ? PT[slot].x : k == 1 ? p.freq : k == 2 ? p.didReset : p.oneShot; }
    double envGet(int k) const { switch (k) { case 0: return env.time; case 1: return env.mouseX; case 2: return env.mouseY; case 3: return env.bpm; case 4: return env.beat; case 5: return env.dt; case 6: return env.layer; default: return env.copy; } }
    void tick() { if (++env.ops > 200000 && !failed) { failed = true; error = "loop limit reached (possible endless loop)"; } }
    Val ev(const Node* n) {
        switch (n->op) {
            case NUM: return n->num;
            case LOCAL: return F[n->slot];
            case GLOBAL: return G[n->slot];
            case ENVF: return envGet(n->k);
            case ENVOBJ: return 0.0;
            case MEMBER: { if (n->k == 3) { ev(n->a); return 1.0; } if (n->a->op == ENVOBJ) return n->slot >= 0 ? (osci ? oenvGet(n->slot) : envGet(n->slot)) : NAN; Val v = ev(n->a); if (v.n == 0 || n->k < 0) return NAN; return n->k < v.n ? v.at(n->k) : 0.0; }
            case PHASOR: return PT[n->slot].x;
            case PHFIELD: return phf(n->slot, n->k);
            case PHSET: { Val v = ev(n->a); double x = v.n == 0 && !std::isnan(v.x) ? v.x : 0; phf(n->slot, n->k) = x; if (n->k == 1) phasors[n->slot].own = true; return x; }
            case PHMETH: {
                Phasor& p = phasors[n->slot]; const double a = n->a ? ev(n->a).x : 0;
                if (n->k == 0) { PT[n->slot].x = 0; p.didReset = 1; }
                else if (n->k == 1) { p.freq = std::isnan(a) ? 0 : a; p.own = true; }
                else if (n->k == 2) { p.freq = a > 0 ? 1 / a : 0; p.own = true; }
                else if (n->k == 3) { p.freq = 440 * std::pow(2.0, (a - 69) / 12); p.own = true; }
                return 0.0;
            }
            case VEC: { Val v(0.0, 0.0, 0.0); for (size_t i = 0; i < n->list.size(); i++) { Val x = ev(n->list[i]); v.set((int)i, x.n == 0 && !std::isnan(x.x) ? x.x : 0); } return v; }
            case CTOR: {
                const size_t c = n->list.size();
                if (c == 1) { Val v = ev(n->list[0]); if (v.n != 0) return v; return n->dim == 2 ? Val(v.x, v.x) : Val(v.x, v.x, v.x); }
                Val v = n->dim == 2 ? Val(0.0, 0.0) : Val(0.0, 0.0, 0.0);
                for (size_t i = 0; i < c; i++) { Val x = ev(n->list[i]); if ((int)i < n->dim) v.set((int)i, x.n == 0 && !std::isnan(x.x) ? x.x : 0); }
                return v;
            }
            case INDEX: { Val v = ev(n->a); const double i = std::trunc(ev(n->b).x); if (v.n == 0) return i == 0 ? v.x : 0.0; return i >= 0 && i < v.n ? v.at((int)i) : 0.0; }
            case METHOD: { Val o = ev(n->a); Val A[4]; for (int i = 0; i < n->argc; i++) A[i] = ev(n->list[i]); Val r = callM(n->k, o, n->argc, A); if (n->b) var(n->b) = r; return r; }
            case CAST: { Val v = ev(n->a); if (n->k == 0) { if (v.n == 0) v.x = std::trunc(v.x); return v; } return (double)(v.n != 0 || v.x != 0); }
            case NEG: { Val v = ev(n->a); v.x = -v.x; v.y = -v.y; v.z = -v.z; return v; }
            case NOT: return (double)(ev(n->a).x == 0);
            case PREINC: { Val& r = var(n->a); r.x += n->k; return r; }
            case POSTINC: { Val& r = var(n->a); Val v = r; r.x += n->k; return v; }
            case BIN: { Val a = ev(n->a), b = ev(n->b); return vop(n->k, a, b); }
            case CMP: { double a = ev(n->a).x, b = ev(n->b).x; return bin(n->k, a, b); }
            case AND: return (double)(ev(n->a).x != 0 && ev(n->b).x != 0);
            case OR: return (double)(ev(n->a).x != 0 || ev(n->b).x != 0);
            case ASSIGN: {
                if (n->k < 0) { Val v = ev(n->b); if (n->a->intv && v.n == 0) v.x = std::trunc(v.x); var(n->a) = v; return v; }
                Val a = var(n->a), b = ev(n->b), v = vop(n->k, a, b); if (n->a->intv && v.n == 0) v.x = std::trunc(v.x); var(n->a) = v; return v;
            }
            case ASSIGNC: {
                Val v = ev(n->b); Val& a = var(n->a);
                if (a.n == 0) return v.x;
                double cur = a.at(n->slot), nv = n->k < 0 ? v.x : bin(n->k, cur, v.x);
                if (n->slot < a.n) a.set(n->slot, nv);
                return nv;
            }
            case TERN: return ev(n->a).x != 0 ? ev(n->b) : ev(n->c);
            case LEVEL: { int k = (int)std::floor(ev(n->a).x + 0.5) - 1; return env.lv && k >= 0 && k < 4 ? (double)env.lv[k] : 0.0; }
            case CALLFN: {
                Func* fn = n->fn; env.calls++;
                if (fn->busy) { if (!failed) { failed = true; error = "recursion is not supported"; } return 0.0; }
                for (size_t i = 0; i < n->list.size(); i++) { Val v = ev(n->list[i]); if (fn->ip[i] && v.n == 0) v.x = std::trunc(v.x); fn->frame[i] = v; }
                Val* sv = F; F = fn->frame.data(); fn->busy = true; RV = Val();
                ex(fn->body);
                F = sv; fn->busy = false; Val v = RV; RV = Val(); return v;
            }
            case CALLB: { Val A[9]; for (int i = 0; i < n->argc; i++) A[i] = ev(n->list[i]); return callB(n->k, n->argc, A); }
            default: return 0.0;
        }
    }
    // returns true when a return statement ran
    bool ex(const Node* n) {
        if (failed) return true;
        switch (n->op) {
            case SEQ: for (Node* s : n->list) if (ex(s)) return true; return false;
            case DECL: { Val v; if (n->a) { v = ev(n->a); if (n->intv && v.n == 0) v.x = std::trunc(v.x); } else if (n->dim == 2) v = Val(0.0, 0.0); else if (n->dim == 3) v = Val(0.0, 0.0, 0.0); if (n->global) G[n->slot] = v; else F[n->slot] = v; return false; }
            case IF: return ev(n->a).x != 0 ? ex(n->b) : n->c ? ex(n->c) : false;
            case WHILE: while (!failed && ev(n->a).x != 0) { tick(); if (ex(n->b)) return true; } return false;
            case FOR: if (n->a) ex(n->a); while (!failed && (!n->b || ev(n->b).x != 0)) { tick(); if (ex(n->d)) return true; if (n->c) ev(n->c); } return false;
            case RET: RV = n->a ? ev(n->a) : Val(); return true;
            case EXPR: ev(n->a); return false;
            default: return false;
        }
    }
};

}  // namespace vs
