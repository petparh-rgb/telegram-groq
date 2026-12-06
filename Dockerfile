FROM node:22-bookworm-slim
WORKDIR /app
RUN npm install --global pnpm@8.15.9
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile
COPY --chown=node:node src ./src
COPY --chown=node:node data ./data
ENV NODE_ENV=production
USER node
CMD ["node","src/bot.js"]
