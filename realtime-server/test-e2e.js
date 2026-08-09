const { MongoClient, ObjectId } = require("mongodb");
const { io } = require("socket.io-client");
const http = require("http");
const { exec } = require("child_process");

async function runTest() {
  console.log("Starting local E2E test...");

  // 1. Connect to MongoDB to setup test data
  const uri = "mongodb://127.0.0.1:27017/karate-mastery-hub";
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db();

  // Create two fake users
  const userAId = new ObjectId();
  const userBId = new ObjectId();
  const chatId = new ObjectId();

  await db.collection("users").insertMany([
    { _id: userAId, fullName: "Test User A", role: "student" },
    { _id: userBId, fullName: "Test User B", role: "student" },
  ]);

  await db.collection("chats").insertOne({
    _id: chatId,
    type: "direct",
    participants: [userAId, userBId],
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  console.log("Test data setup in DB.");

  // 2. Start the Socket.IO server as a child process
  const serverProcess = exec("node server.js", {
    env: { ...process.env, PORT: 4001, REALTIME_WEBHOOK_SECRET: "test-secret" },
  });

  // Wait for server to start
  await new Promise((resolve) => setTimeout(resolve, 2000));
  console.log("Socket.IO Server started on port 4001.");

  try {
    // 3. Connect User A and User B
    const socketA = io("http://localhost:4001", { query: { userId: userAId.toString() } });
    const socketB = io("http://localhost:4001", { query: { userId: userBId.toString() } });

    await new Promise((resolve, reject) => {
      let connectedCount = 0;
      const onConnect = () => {
        connectedCount++;
        if (connectedCount === 2) resolve();
      };
      socketA.on("connect", onConnect);
      socketB.on("connect", onConnect);
      setTimeout(() => reject(new Error("Sockets failed to connect")), 3000);
    });

    console.log("User A and User B connected to Socket.IO.");

    // 4. Test Typing Indicator
    console.log("Testing typing indicator (User A typing -> User B receives)...");
    const typingPromise = new Promise((resolve) => {
      socketB.on("typing_start", (data) => {
        if (data.chatId === chatId.toString() && data.userName === "Test User A") {
          resolve(true);
        }
      });
    });

    socketA.emit("typing_start", { chatId: chatId.toString(), userName: "Test User A" });
    const typingSuccess = await Promise.race([
      typingPromise,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Timeout waiting for typing indicator")), 2000),
      ),
    ]);
    if (typingSuccess) console.log("✅ Typing indicator successful.");

    // 5. Test Private Conversation Isolation (Unauthorized access)
    console.log("Testing unauthorized typing emit...");
    const maliciousSocket = io("http://localhost:4001", {
      query: { userId: new ObjectId().toString() },
    });
    await new Promise((resolve) => {
      maliciousSocket.on("connect", resolve);
    });

    let maliciousTypingReceived = false;
    socketB.on("typing_start", (data) => {
      if (data.userName === "Malicious User") maliciousTypingReceived = true;
    });
    maliciousSocket.emit("typing_start", { chatId: chatId.toString(), userName: "Malicious User" });
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (!maliciousTypingReceived) console.log("✅ Unauthorized typing blocked.");
    else throw new Error("Unauthorized typing leaked.");
    maliciousSocket.disconnect();

    // 6. Test Webhook (Message delivery)
    console.log("Testing new_message webhook delivery...");

    const messagePromiseA = new Promise((resolve) => socketA.on("new_message", resolve));
    const messagePromiseB = new Promise((resolve) => socketB.on("new_message", resolve));

    const postData = JSON.stringify({
      type: "new_message",
      chatId: chatId.toString(),
      message: { id: "msg1", text: "Hello World", senderId: userAId.toString() },
    });

    const req = http.request("http://localhost:4001/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-secret",
      },
    });
    req.write(postData);
    req.end();

    await Promise.all([messagePromiseA, messagePromiseB]);
    console.log("✅ Message delivered instantly to both User A and User B.");

    // Clean up
    socketA.disconnect();
    socketB.disconnect();

    console.log("E2E Test Passed Successfully.");
  } catch (err) {
    console.error("Test failed:", err);
  } finally {
    // Cleanup DB
    await db.collection("users").deleteMany({ _id: { $in: [userAId, userBId] } });
    await db.collection("chats").deleteOne({ _id: chatId });
    await client.close();

    // Kill child process
    serverProcess.kill();
  }
}

runTest();
