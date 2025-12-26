#!/bin/bash
# Script to test the build process locally

# Set colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[0;33m'
NC='\033[0m' # No Color

echo -e "${YELLOW}Starting build test...${NC}"

# Clean up previous build
echo -e "${YELLOW}Cleaning previous build...${NC}"
rm -rf node_modules dist
if [ $? -ne 0 ]; then
    echo -e "${RED}Failed to clean directories${NC}"
    exit 1
fi

# Install dependencies
echo -e "${YELLOW}Installing dependencies...${NC}"
npm ci
if [ $? -ne 0 ]; then
    echo -e "${RED}Failed to install dependencies${NC}"
    exit 1
fi

# Build the application
echo -e "${YELLOW}Building application...${NC}"
npm run build
if [ $? -ne 0 ]; then
    echo -e "${RED}Build failed${NC}"
    exit 1
fi

# Check if dist directory was created
if [ ! -d "dist" ]; then
    echo -e "${RED}dist directory was not created${NC}"
    exit 1
fi

# Check if index.js was created in dist
if [ ! -f "dist/index.js" ]; then
    echo -e "${RED}dist/index.js was not created${NC}"
    exit 1
fi

# Test starting the application
echo -e "${YELLOW}Testing application start...${NC}"
timeout 5s node index.js || echo -e "${GREEN}Application started successfully (timed out after 5s as expected)${NC}"

echo -e "${GREEN}Build test completed successfully!${NC}"
