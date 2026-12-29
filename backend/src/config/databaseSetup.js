import dns from "node:dns";

// The MongoDB driver uses Node DNS for both SRV and TXT discovery.
export function configureDatabaseDns(environment) {
  if (environment === "development") dns.setServers(["8.8.8.8", "8.8.4.4"]);
}

export function databaseOptions() {
  return {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
    maxPoolSize: 10,
    minPoolSize: 0,
    maxIdleTimeMS: 60000,
  };
}
