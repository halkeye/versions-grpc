package config

import (
	"strings"
	"testing"
)

func TestLoadRepoConfig(t *testing.T) {
	cfg, err := Load("../../config.yaml")
	if err != nil {
		t.Fatal(err)
	}
	if len(cfg.Apps) == 0 {
		t.Fatal("expected at least one app")
	}
}

func TestParse(t *testing.T) {
	tests := []struct {
		name    string
		yaml    string
		wantErr string
	}{
		{
			name: "valid",
			yaml: `
apps:
  a: {demo: {count: 3}}
  b: {grpc: {addresses: [host:443]}}
  c: {http: {addresses: ["https://example.com/api/version"]}}
`,
		},
		{name: "unknown field", yaml: "apps:\n  a:\n    demo:\n    count: 10\n", wantErr: "field count not found"},
		{name: "addresses not a list", yaml: "apps:\n  a:\n    grpc:\n      addresses: host\n", wantErr: "cannot unmarshal"},
		{name: "no source", yaml: "apps:\n  a: {}\n", wantErr: "exactly one of"},
		{name: "two sources", yaml: "apps:\n  a: {demo: {count: 1}, grpc: {addresses: [x]}}\n", wantErr: "exactly one of"},
		{name: "zero count", yaml: "apps:\n  a: {demo: {count: 0}}\n", wantErr: "demo.count"},
		{name: "empty addresses", yaml: "apps:\n  a: {http: {addresses: []}}\n", wantErr: "http.addresses"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := Parse([]byte(tt.yaml))
			if tt.wantErr == "" {
				if err != nil {
					t.Fatalf("unexpected error: %v", err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tt.wantErr) {
				t.Fatalf("got error %v, want one containing %q", err, tt.wantErr)
			}
		})
	}
}
