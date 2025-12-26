# Use official Node.js image
FROM node:18-alpine

# Set working directory
WORKDIR /app


# Copy package files and build config
COPY package*.json ./
COPY tsconfig.build.json ./
COPY tsconfig.json ./

# Copy the entire codebase first
COPY . .

# Install dependencies
RUN npm install

# Build TypeScript
RUN npm run build

# Expose the port your app runs on
EXPOSE 3000

# Start the app
CMD ["npm", "start"]
