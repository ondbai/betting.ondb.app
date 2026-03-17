import { createCallerFactory, createTRPCRouter } from "~/server/api/trpc";
import { sportsRouter } from "~/server/api/routers/sports";
import { ticketsRouter } from "~/server/api/routers/tickets";
import { adminRouter } from "~/server/api/routers/admin";

export const appRouter = createTRPCRouter({
  sports:  sportsRouter,
  tickets: ticketsRouter,
  admin:   adminRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
