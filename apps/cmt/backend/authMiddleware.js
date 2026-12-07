import jwt from "jsonwebtoken";

// Middleware to read cmt_id cookie and attach req.user
export default function authMiddleware(req, _res, next) {
  const cookieHeader = req.headers.cookie || "";
  let token = null;

  // Find cmt_id in the Cookie header
  cookieHeader.split(";").forEach((pair) => {
    const [name, value] = pair.trim().split("=");
    if (name === "cmt_id") {
      token = value;
    }
  });

  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const shibb = process.env.CMT_LOGIN_MODE === "shibb";
    const secret = process.env.JWT_SECRET || (shibb ? null : "dev-secret");
    if (!secret || (shibb && secret === "dev-secret")) throw new Error("Session verification is not configured");
    const decoded = jwt.verify(token, secret, {algorithms: ["HS256"],
      ...(shibb && {issuer: "cmt", audience: "cmt"})});
    req.user = decoded; // Identity only; databaseAuthorization resolves current permissions.
  } catch (err) {
    console.error("Failed to verify JWT:", err.message);
    req.user = null;
  }

  return next();
}
