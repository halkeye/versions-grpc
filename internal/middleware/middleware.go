// Package middleware is a collection of various http middleware
package middleware

import (
	"net/http"
	"time"

	slogctx "github.com/veqryn/slog-context"
)

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(code int) {
	r.status = code
	r.ResponseWriter.WriteHeader(code)
}

func (r *statusRecorder) Flush() {
	if r.ResponseWriter == nil {
		return
	}

	if fl, ok := r.ResponseWriter.(http.Flusher); ok {
		if fl != nil {
			fl.Flush()
		}
	}
}

// LoggingMiddleware is a middleware that logs each request in a standard way
func LoggingMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}

		r.WithContext(slogctx.With(r.Context()))

		next.ServeHTTP(rec, r)

		slogctx.Info(r.Context(), "http request",
			"method", r.Method,
			"path", r.URL.Path,
			"status", rec.status,
			"duration", time.Since(start),
			"remote_addr", r.RemoteAddr,
		)
	})
}

// ErrorMiddleware is a middleware that records errors to slog
func ErrorMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if err := recover(); err != nil {
				w.WriteHeader(http.StatusInternalServerError)
				slogctx.Info(r.Context(), "error with http request", "err", err)
			}
		}()

		next.ServeHTTP(w, r)

	})
}
