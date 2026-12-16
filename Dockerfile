# One image runs NeoERP: the API serves the web app and runs migrations on start.
# The same image runs in the cloud or on a server in your office.
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm turbo run build --filter=@neoerp/api... --filter=@neoerp/web
RUN pnpm deploy --filter=@neoerp/api --prod --legacy /out

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 WEB_DIST=/app/web
COPY --from=build /out /app
COPY --from=build /app/apps/web/dist /app/web
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
