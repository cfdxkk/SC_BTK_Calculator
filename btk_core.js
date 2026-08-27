
const INF = Infinity;

const CATEGORIES = [];
for (const w of WEAPONS) {
  if (!CATEGORIES.includes(w.category)) CATEGORIES.push(w.category);
}
const CATEGORIES_MAIN = CATEGORIES.filter(c => c !== "自定义武器");
const WEAPONS_BY_CAT = {};
for (const c of CATEGORIES_MAIN) {
  WEAPONS_BY_CAT[c] = WEAPONS.filter(w => w.category === c);
}

const ARMOR_DISPLAY = Object.keys(ARMOR_KEYS);
const TARGET_DISPLAY = Object.keys(TARGETS);
const PARTS = [["头部", "head"], ["躯干", "torso"], ["手臂", "arms"], ["腿部", "legs"]];

function perShotDamage(weapon, armorMult, armorCaps, partMult, partCap, boost, charged) {
  let total = 0;
  for (const t of DAMAGE_TYPES) {
    let d = weapon.damage[t] * (1 + boost);
    d *= armorMult[t] || 0;
    const c = armorCaps[t];
    if (c && c > 0) d = Math.min(d, c);
    total += d;
  }
  total *= weapon.mult * weapon.pellet;
  if (charged && weapon.alphaCharged !== null && weapon.alphaCharged !== undefined) {
    total *= weapon.chargeDM || 1;
  }
  total *= partMult;
  if (partCap && partCap > 0) total = Math.min(total, partCap);
  return total;
}

function calc(weapon, armorKey, target, partKey, boost, charged) {
  const am = ARMORS[ARMOR_KEYS[armorKey]];
  const dmg = perShotDamage(
    weapon,
    am.mult,
    am.caps || {},
    target.parts[partKey],
    target.cap,
    boost,
    charged
  );
  const health = target.health;
  const rpm = weapon.fireRate || 0;
  const btk = dmg > 0 ? Math.ceil(health / dmg) : INF;
  let ttkMs = INF;
  if (rpm > 0 && btk !== INF) {
    ttkMs = ((btk - 1) * 60 / rpm) * 1000;
  }
  const dps = rpm > 0 ? dmg * rpm / 60 : 0;
  return { dmg: dmg, btk: btk, ttk_ms: ttkMs, dps: dps, health: health };
}

function fmtBtk(n) { return n === INF ? "∞" : String(Math.round(n)); }
function fmtMs(v) { return v === INF ? "∞" : Math.round(v) + " ms"; }

function isChargeWeapon(w) {
  return w && w.alphaCharged !== null && w.alphaCharged !== undefined && (w.flags || "").includes("蓄力");
}

function getWeaponByName(name) {
  for (const w of WEAPONS) {
    if (w.name === name) return w;
  }
  return null;
}

function makeCustomWeapon(dmg, rpm, pellet, dtype) {
  const dmgmap = {};
  for (const t of DAMAGE_TYPES) dmgmap[t] = 0;
  dmgmap[dtype === "物理" ? "DamagePhysical" : "DamageEnergy"] = Math.max(0, dmg);
  return {
    name: "自定义武器", category: "自定义武器", fireRate: Math.max(0, rpm),
    heatPerShot: 0, damage: dmgmap, pellet: Math.max(1, parseInt(pellet || 1)), mult: 1,
    alpha: Math.max(0, dmg) * Math.max(1, parseInt(pellet || 1)),
    alphaCharged: null, chargeTime: null, chargeDM: null, chargeBurst: null,
    dps: null, flags: "常规", note: "", is_custom: true
  };
}

function makeCustomTarget(health, head, torso, arms, legs, armorKey) {
  return {
    health: parseFloat(health),
    parts: { head: parseFloat(head), torso: parseFloat(torso), arms: parseFloat(arms), legs: parseFloat(legs) },
    armor: armorKey,
    cap: null
  };
}

function applyEffective(weapon, alpha, rpm) {
  if (!weapon || weapon.is_custom) return weapon;
  const out = JSON.parse(JSON.stringify(weapon));
  if (alpha !== "" && alpha !== undefined && alpha !== null) {
    const a = parseFloat(alpha);
    if (!isNaN(a) && a > 0) {
      const ratio = a / out.alpha;
      for (const t of DAMAGE_TYPES) out.damage[t] *= ratio;
      out.alpha = a;
      out.is_customized = true;
    }
  }
  if (rpm !== "" && rpm !== undefined && rpm !== null) {
    const r = parseFloat(rpm);
    if (!isNaN(r) && r > 0) {
      out.fireRate = r;
      out.is_customized = true;
    }
  }
  return out;
}

function resolveWeapon(q, key) {
  const name = q[key] || "";
  if (name === "自定义武器") return buildCustomWeapon(q);
  return getWeaponByName(name);
}

function buildCustomWeapon(q) {
  if (q.custom_damage === undefined || q.custom_damage === null || q.custom_damage === "") return null;
  return makeCustomWeapon(parseFloat(q.custom_damage), parseFloat(q.custom_rpm), parseInt(q.custom_pellet), q.custom_type || "物理");
}

function resolveTarget(q) {
  const ct = buildCustomTarget(q);
  if (ct) return ct;
  const name = q.target || "普通AI";
  const t = TARGETS[name] || TARGETS["普通AI"];
  return Object.assign({ name: name }, t);
}

function buildCustomTarget(q) {
  if (q.custom_target_health === undefined || q.custom_target_health === null || q.custom_target_health === "") return null;
  return makeCustomTarget(
    parseFloat(q.custom_target_health),
    parseFloat(q.custom_target_head || 1.5),
    parseFloat(q.custom_target_torso || 1.0),
    parseFloat(q.custom_target_arms || 0.8),
    parseFloat(q.custom_target_legs || 0.8),
    q.armor || "无护甲"
  );
}
