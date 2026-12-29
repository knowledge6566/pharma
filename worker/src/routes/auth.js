
import { Hono } from "hono";
import {
  hashPassword,
  verifyPassword,
  createToken
} from "../utils/crypto.js";

const auth = new Hono();
const encoder = new TextEncoder();

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function hashResetToken(token) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(token)
  );
  return bytesToHex(new Uint8Array(digest));
}

// OWNER REGISTRATION
auth.post("/register", async (c) => {
  try {
    const body = await c.req.json();

    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!name || !email || !password) {
      return c.json({ message: "Name, email and password are required." }, 400);
    }

    if (name.length < 2 || name.length > 80) {
      return c.json({ message: "Name must be 2–80 characters." }, 400);
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return c.json({ message: "Please enter a valid email address." }, 400);
    }

    if (password.length < 8 || password.length > 128) {
      return c.json({ message: "Password must be between 8 and 128 characters." }, 400);
    }

    const existing = await c.env.DB.prepare(
      "SELECT id FROM users WHERE email = ?"
    ).bind(email).first();

    if (existing) {
      return c.json({ message: "An account with this email already exists." }, 409);
    }

    const id = crypto.randomUUID();
    const passwordHash = await hashPassword(password);

    await c.env.DB.prepare(`
      INSERT INTO users (id, name, email, password_hash, role)
      VALUES (?, ?, ?, ?, 'owner')
    `).bind(id, name, email, passwordHash).run();

    const user = { id, name, email, role: "owner" };
    const token = await createToken(user, c.env.JWT_SECRET);

    return c.json({ token, user }, 201);
  } catch (error) {
    console.error("Registration error:", error);
    return c.json({ message: "Registration failed." }, 500);
  }
});

// OWNER LOGIN
auth.post("/login", async (c) => {
  console.log("LOGIN DEBUG: local login route reached");
  try {
    const body = await c.req.json();

    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return c.json({ message: "Email and password are required." }, 400);
    }

    const user = await c.env.DB.prepare(`
      SELECT id, name, email, password_hash, role
      FROM users WHERE email = ?
    `).bind(email).first();

    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return c.json({ message: "Incorrect email or password." }, 401);
    }

    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    };

    const token = await createToken(safeUser, c.env.JWT_SECRET);
    return c.json({ token, user: safeUser });
  } catch (error) {
    console.error("Login error:", error);
    return c.json({ message: "Login failed." }, 500);
  }
});

// FORGOT PASSWORD
auth.post("/forgot-password", async (c) => {
  try {
    const body = await c.req.json();
    const email = String(body.email || "").trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return c.json({ message: "Please enter a valid email address." }, 400);
    }

    const response = {
      success: true,
      message: "If an account exists with this email, a reset link will be sent."
    };

    const user = await c.env.DB.prepare(`
      SELECT id, name, email FROM users
      WHERE email = ? AND role = 'owner'
    `).bind(email).first();

    if (!user) return c.json(response);

    const randomBytes = crypto.getRandomValues(new Uint8Array(32));
    const resetToken = bytesToHex(randomBytes);
    const tokenHash = await hashResetToken(resetToken);
    const tokenId = crypto.randomUUID();

    await c.env.DB.prepare(`
      DELETE FROM password_reset_tokens
      WHERE user_id = ? AND used_at IS NULL
    `).bind(user.id).run();

    await c.env.DB.prepare(`
      INSERT INTO password_reset_tokens
      (id, user_id, token_hash, expires_at)
      VALUES (?, ?, ?, datetime('now', '+30 minutes'))
    `).bind(tokenId, user.id, tokenHash).run();

    const resetUrl =
      `https://knowledge6566.github.io/pharma/pages/reset-password.html?token=${encodeURIComponent(resetToken)}`;

    const safeName = user.name.replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${c.env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: "MediWeb <noreply@nishublogs.online>",
        to: [user.email],
        subject: "Reset your MediWeb password",
        html: `
          <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#222">
            <h2>Reset your password</h2>
            <p>Hello ${safeName},</p>
            <p>We received a request to reset your MediWeb password.</p>
            <p>
              <a href="${resetUrl}" style="display:inline-block;background:#2563eb;color:white;padding:13px 22px;text-decoration:none;border-radius:7px">
                Reset Password
              </a>
            </p>
            <p>This link expires in 30 minutes and can only be used once.</p>
            <p>If you did not request this, ignore this email.</p>
          </div>
        `
      })
    });

    if (!emailResponse.ok) {
      const details = await emailResponse.text();
      console.error("Resend error:", details);

      await c.env.DB.prepare(`
        DELETE FROM password_reset_tokens WHERE id = ?
      `).bind(tokenId).run();

      return c.json({ message: "Unable to send reset email. Please try again later." }, 502);
    }

    return c.json(response);
  } catch (error) {
    console.error("Forgot password error:", error);
    return c.json({ message: "Unable to process your request." }, 500);
  }
});

// RESET PASSWORD
auth.post("/reset-password", async (c) => {
  try {
    const body = await c.req.json();
    const token = String(body.token || "");
    const password = String(body.password || "");

    if (token.length !== 64) {
      return c.json({ message: "Invalid or expired reset link." }, 400);
    }

    if (password.length < 8 || password.length > 128) {
      return c.json({ message: "Password must be between 8 and 128 characters." }, 400);
    }

    const tokenHash = await hashResetToken(token);
    const passwordHash = await hashPassword(password);

    const results = await c.env.DB.batch([
      c.env.DB.prepare(`
        UPDATE users
        SET password_hash = ?
        WHERE id = (
          SELECT user_id FROM password_reset_tokens
          WHERE token_hash = ?
            AND used_at IS NULL
            AND expires_at > CURRENT_TIMESTAMP
        )
      `).bind(passwordHash, tokenHash),

      c.env.DB.prepare(`
        UPDATE password_reset_tokens
        SET used_at = CURRENT_TIMESTAMP
        WHERE token_hash = ?
          AND used_at IS NULL
          AND expires_at > CURRENT_TIMESTAMP
      `).bind(tokenHash)
    ]);

    if (!results[0]?.meta?.changes || !results[1]?.meta?.changes) {
      return c.json({ message: "Invalid or expired reset link." }, 400);
    }

    return c.json({
      success: true,
      message: "Password reset successfully. You can now log in."
    });
  } catch (error) {
    console.error("Reset password error:", error);
    return c.json({ message: "Unable to reset password." }, 500);
  }
});

export default auth;
