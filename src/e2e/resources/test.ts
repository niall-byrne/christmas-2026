import { expect, test as base } from "@playwright/test"
import { e2eWorkerStorageCookie } from "@/e2e/resources/api"
import { currentE2EWorkerIndex, flushTestRedis } from "@/e2e/resources/redis"

type TestFixtures = {
  resetRedis: void
}

type WorkerFixtures = {
  workerRedis: void
}

export { expect }

export const test = base.extend<TestFixtures, WorkerFixtures>({
  workerRedis: [
    async ({}, use, workerInfo) => {
      if (currentE2EWorkerIndex() !== workerInfo.parallelIndex) {
        throw new Error("Playwright worker index does not match its Redis DB")
      }
      await flushTestRedis()
      await use().finally(flushTestRedis)
    },
    { scope: "worker", auto: true },
  ],
  storageState: async ({}, provide) => {
    await provide({ cookies: [e2eWorkerStorageCookie()], origins: [] })
  },
  resetRedis: [
    async ({}, use) => {
      await flushTestRedis()
      await use().finally(flushTestRedis)
    },
    { auto: true },
  ],
})
