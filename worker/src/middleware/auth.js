
import { verifyToken } from "../utils/crypto.js";

export async function protect(c, next) {
  const authorization = c.req.header("Authorization") || "";

  if (!authorization.startsWith("Bearer ")) {
    return c.json({
      message: "Please log in to continue."
    }, 401);
  }

  const token = authorization.slice(7);
  const payload = await verifyToken(token, c.env.JWT_SECRET);

  if (!payload) {
    console.error("JWT DEBUG: verification failed", {
      tokenPresent: Boolean(token),
      tokenParts: token.split(".").length,
      secretPresent: Boolean(c.env.JWT_SECRET),
      secretLength: c.env.JWT_SECRET?.length
    });
    return c.json({
      message: "Invalid or expired session."
    }, 401);
  }

  console.log("JWT DEBUG: signature verified", {
    subjectPresent: Boolean(payload.sub)
  });

  const user = await c.env.DB.prepare(`
    SELECT id, name, email, role
    FROM users
    WHERE id = ?
  `).bind(payload.sub).first();

  if (!user) {
    return c.json({ message: "Account not found." }, 401);
  }

  c.set("user", user);

  await next();
}

// Allow only platform administrators
export async function requireAdmin(c, next) {
  const user = c.get("user");

  if (!user || user.role !== "admin") {
    return c.json({
      success: false,
      message: "Admin access required."
    }, 403);
  }

  await next();
}
