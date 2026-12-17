import app from "#src/app";
import "#src/config/auth";

import { connectDB, disconnectDB } from "#src/config/database";

import { env } from "#src/config/environment";

const PORT = env.PORT;
const SHUTDOWN_TIMEOUT = 15000;

let server;
let isShuttingDown = false;
let shutdownExitCode = 0;

const startupController = new AbortController();

/*
 * ===============================================
 * Graceful Shutdown
 * ===============================================
 */

async function gracefulShutdown(reason, exitCode = 0) {
  shutdownExitCode = Math.max(shutdownExitCode, exitCode);

  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  startupController.abort();

  console.log(`\n[Server] Shutdown initiated: ${reason}`);

  const forceShutdown = setTimeout(() => {
    console.error("[Server] Shutdown timeout exceeded.");

    server?.closeAllConnections();

    process.exit(1);
  }, SHUTDOWN_TIMEOUT);

  forceShutdown.unref();

  /*
   * Stop accepting new HTTP connections.
   * Allow existing requests to complete.
   */

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error && error.code !== "ERR_SERVER_NOT_RUNNING") {
            return reject(error);
          }

          resolve();
        });
      });

      console.log("[Server] HTTP server closed.");
    }
  } catch (error) {
    shutdownExitCode = 1;

    console.error("[Server] Failed to close HTTP server:", error.message);
  }

  /*
   * Close the MongoDB connection pool.
   */

  try {
    await disconnectDB();
  } catch (error) {
    shutdownExitCode = 1;

    console.error("[Server] Failed to disconnect database:", error.message);
  }

  clearTimeout(forceShutdown);

  console.log("[Server] Shutdown completed.");

  process.exit(shutdownExitCode);
}

/*
 * ===============================================
 * Process-Level Error Handling
 * ===============================================
 */

process.on("uncaughtException", (error) => {
  console.error("[Process] UNCAUGHT EXCEPTION!");
  console.error(error);

  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  console.error("[Process] UNHANDLED REJECTION!");
  console.error(reason);

  void gracefulShutdown("Unhandled promise rejection", 1);
});

/*
 * ===============================================
 * Server Startup
 * ===============================================
 */

async function startServer() {
  try {
    await connectDB({
      signal: startupController.signal,
    });

    if (isShuttingDown) {
      return;
    }

    server = app.listen(PORT, () => {
      console.log(`[Server] HRMS server running on port ${PORT}`);
      console.log(`[Server] Environment: ${env.NODE_ENV}`);
      console.log(`[Server] URL: http://localhost:${PORT}`);
    });

    /*
     * HTTP Server Configuration
     */

    server.requestTimeout = 30000;
    server.headersTimeout = 15000;
    server.keepAliveTimeout = 5000;

    /*
     * HTTP Server Error Handling
     */

    server.on("error", (error) => {
      switch (error.code) {
        case "EADDRINUSE":
          console.error(`[Server] Port ${PORT} is already in use.`);
          break;

        case "EACCES":
          console.error(`[Server] Permission denied for port ${PORT}.`);
          break;

        default:
          console.error("[Server] HTTP server error:", error.message);
      }

      void gracefulShutdown("HTTP server error", 1);
    });
  } catch (error) {
    if (isShuttingDown) {
      return;
    }

    console.error("[Server] Startup failed:", error.message);

    await gracefulShutdown("Startup failure", 1);
  }
}

/*
 * ===============================================
 * Operating System Signal Handlers
 * ===============================================
 */

process.on("SIGINT", () => {
  void gracefulShutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void gracefulShutdown("SIGTERM");
});

/*
 * ===============================================
 * Start Application
 * ===============================================
 */

startServer();
