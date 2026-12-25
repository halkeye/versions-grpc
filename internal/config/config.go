// Package config loads the server's YAML configuration.
package config

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"sort"

	"go.yaml.in/yaml/v3"
)

// Config is the top-level server configuration.
type Config struct {
	// Apps maps an app name to where its instances' versions come from.
	Apps map[string]App `yaml:"apps"`
}

// App describes how to discover the instances of one app.
// Exactly one of Demo, GRPC or HTTP must be set.
type App struct {
	Demo *DemoSource `yaml:"demo"`
	GRPC *GRPCSource `yaml:"grpc"`
	HTTP *HTTPSource `yaml:"http"`
}

// DemoSource generates fake instances, for trying out the UI.
type DemoSource struct {
	// Count is how many fake instances to generate.
	Count int `yaml:"count"`
}

// GRPCSource asks each address for its version over gRPC.
type GRPCSource struct {
	Addresses []string `yaml:"addresses"`
}

// HTTPSource fetches each URL to get its version.
type HTTPSource struct {
	Addresses []string `yaml:"addresses"`
}

// Load reads and validates the config file at path.
func Load(path string) (*Config, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("reading config: %w", err)
	}
	cfg, err := Parse(data)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	return cfg, nil
}

// Parse decodes and validates YAML config. Unknown fields are an error, so typos are caught early.
func Parse(data []byte) (*Config, error) {
	dec := yaml.NewDecoder(bytes.NewReader(data))
	dec.KnownFields(true)

	var cfg Config
	if err := dec.Decode(&cfg); err != nil {
		return nil, fmt.Errorf("parsing config: %w", err)
	}
	if err := cfg.Validate(); err != nil {
		return nil, err
	}
	return &cfg, nil
}

// Validate reports every problem found in the config.
func (c *Config) Validate() error {
	var errs []error
	for _, name := range c.AppNames() {
		if err := c.Apps[name].validate(); err != nil {
			errs = append(errs, fmt.Errorf("app %q: %w", name, err))
		}
	}
	return errors.Join(errs...)
}

// AppNames returns the configured app names in sorted order.
func (c *Config) AppNames() []string {
	names := make([]string, 0, len(c.Apps))
	for name := range c.Apps {
		names = append(names, name)
	}
	sort.Strings(names)
	return names
}

func (a App) validate() error {
	sources := 0
	if a.Demo != nil {
		sources++
		if a.Demo.Count <= 0 {
			return errors.New("demo.count must be greater than 0")
		}
	}
	if a.GRPC != nil {
		sources++
		if len(a.GRPC.Addresses) == 0 {
			return errors.New("grpc.addresses must not be empty")
		}
	}
	if a.HTTP != nil {
		sources++
		if len(a.HTTP.Addresses) == 0 {
			return errors.New("http.addresses must not be empty")
		}
	}
	if sources != 1 {
		return fmt.Errorf("exactly one of demo, grpc or http must be set, found %d", sources)
	}
	return nil
}
