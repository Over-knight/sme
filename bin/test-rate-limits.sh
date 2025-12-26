#!/bin/bash

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Test login rate limit: 5 allowed, 6th should be blocked
for i in {1..6}
do
  echo -e "${CYAN}Login attempt $i:${NC}"
  status=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email":"test@example.com","password":"wrong"}')
  if [ "$status" = "429" ]; then
    echo -e "${RED}Status: $status (Rate Limited)${NC}"
  elif [ "$status" = "200" ]; then
    echo -e "${GREEN}Status: $status (Success)${NC}"
  else
    echo -e "${YELLOW}Status: $status${NC}"
  fi
  sleep 1
done

echo -e "\n${CYAN}---${NC}\n"

# Test register rate limit: 3 allowed, 4th should be blocked
for i in {1..4}
do
  echo -e "${CYAN}Register attempt $i:${NC}"
  status=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/auth/register \
    -H "Content-Type: application/json" \
    -d '{"email":"newuser@example.com","password":"any"}')
  if [ "$status" = "429" ]; then
    echo -e "${RED}Status: $status (Rate Limited)${NC}"
  elif [ "$status" = "200" ] || [ "$status" = "201" ]; then
    echo -e "${GREEN}Status: $status (Success)${NC}"
  else
    echo -e "${YELLOW}Status: $status${NC}"
  fi
  sleep 1
done

echo -e "\n${CYAN}---${NC}\n"

# Test password reset rate limit: 3 allowed, 4th should be blocked
for i in {1..4}
do
  echo -e "${CYAN}Password reset attempt $i:${NC}"
  status=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/auth/password-reset \
    -H "Content-Type: application/json" \
    -d '{"email":"test@example.com"}')
  if [ "$status" = "429" ]; then
    echo -e "${RED}Status: $status (Rate Limited)${NC}"
  elif [ "$status" = "200" ]; then
    echo -e "${GREEN}Status: $status (Success)${NC}"
  else
    echo -e "${YELLOW}Status: $status${NC}"
  fi
  sleep 1
done

echo -e "\n${GREEN}Done. Check above for ${RED}429${GREEN} responses on the last attempts of each section.${NC}\n"
