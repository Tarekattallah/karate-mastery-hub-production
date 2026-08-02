import { loadEnvFile } from "node:process";

async function main() {
  loadEnvFile(".env");

  const [{ connectToDatabase, mongoose }, { User }, { hashPassword }] = await Promise.all([
    import("../src/lib/mongodb.ts"),
    import("../src/models/User.ts"),
    import("../src/lib/auth.ts"),
  ]);

  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD;

  if (!adminEmail || !adminPassword) {
    console.error("ADMIN_EMAIL and ADMIN_INITIAL_PASSWORD must be set in environment.");
    process.exit(1);
  }

  await connectToDatabase();

  const normalizedEmail = adminEmail.toLowerCase().trim();

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    existing.role = "admin";
    existing.fullName = existing.fullName || "Admin";
    existing.passwordHash = await hashPassword(adminPassword);
    await existing.save();
    console.log("Admin account already exists. Role and password ensured as admin.");
    console.log("Email:", normalizedEmail);
    console.log("User ID:", existing._id.toString());
    await mongoose.disconnect();
    process.exit(0);
  }

  const passwordHash = await hashPassword(adminPassword);
  const user = new User({
    fullName: "Admin",
    email: normalizedEmail,
    passwordHash,
    role: "admin",
    provider: "email",
    emailVerified: true, // Admin bootstrap account is pre-verified
    sessionVersion: 0,
  });

  await user.save();

  await User.updateMany(
    { email: { $ne: normalizedEmail }, role: "admin" },
    { $set: { role: "student" } },
  );

  console.log("Admin account created successfully.");
  console.log("Email:", normalizedEmail);
  console.log("User ID:", user._id.toString());

  await mongoose.disconnect();
}

main().catch((error) => {
  console.error("Admin provisioning failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
