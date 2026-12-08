import { useState } from "react";
import { fullName } from "../hooks/index.js";

const HUES = ["#E5482B", "#2F5D50", "#C8912A", "#3B5BA5", "#8A3B6E"];

export default function Avatar({ user, size = 36 }) {
  const [broken, setBroken] = useState(false);
  if (!user) return null;
  const name = fullName(user);
  const initials = name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const hue = HUES[(user.username?.charCodeAt(0) || 0) % HUES.length];

  return user.avatar_url && !broken ? (
    <img className="avatar" src={user.avatar_url} alt={name} width={size} height={size}
      style={{ width: size, height: size }} onError={() => setBroken(true)} loading="lazy" />
  ) : (
    <span className="avatar avatar--initials" style={{ width: size, height: size, background: hue, fontSize: size * 0.38 }}>
      {initials}
    </span>
  );
}
