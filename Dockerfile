# Node.js build stage for webcomponent
FROM node:24-alpine AS node-builder

WORKDIR /build

ENV NODE_ENV=development

# Copy package files
COPY package*.json vite.config.ts tsconfig*.json ./

# Install dependencies
RUN npm ci

COPY frontend/ frontend/
RUN npm run build

# Go build stage
FROM golang:1.27.5-alpine AS builder

# Install build dependencies
RUN apk add --no-cache git=2.56.1-r0 ca-certificates=20261020-r0 tzdata=2026f-r0

# Set working directory
WORKDIR /build

# Copy go mod files
COPY go.mod go.sum ./

# Download dependencies
RUN go mod download && go mod verify

# Copy source code
COPY . .

# Build the application
# CGO_ENABLED=0 for static binary
# -ldflags="-w -s" to strip debug info and reduce binary size
# -X ...BuildTime stamps the build date (preferred over vcs.time, which builds without .git lack)
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build \
  -ldflags="-w -s -X example/pkg/server.BuildTime=$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  -o /build/connect-go-example \
  ./cmd/server/

# Final stage
FROM alpine:3.25.1

ENV APP_ENV=production \
  GIN_MODE=release

# Install runtime dependencies
RUN apk --no-cache add ca-certificates=20261020-r0 tzdata=2026f-r0

# Create non-root user
RUN addgroup -g 1000 appuser && \
  adduser -D -u 1000 -G appuser appuser

# Set working directory
WORKDIR /app

# Copy binary from builder
COPY --from=builder /build/connect-go-example /app/connect-go-example

# Copy default config (override by mounting a file and passing -config)
COPY config.yaml /app/config.yaml

# Copy built frontend assets from node-builder
COPY --from=node-builder /build/frontend/dist /app/static

# Change ownership
RUN chown -R appuser:appuser /app

# Switch to non-root user
USER 1000

# Expose port (adjust as needed)
EXPOSE 8080

# Run the application
CMD ["/app/connect-go-example", "-staticdir", "/app/static", "-config", "/app/config.yaml"]
