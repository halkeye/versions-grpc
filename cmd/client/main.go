// Package main is the main client binary
package main

import (
	"context"
	"errors"
	"log"
	"net/http"

	greetv1 "example/gen/greet/v1"
	"example/gen/greet/v1/greetv1connect"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"connectrpc.com/otelconnect"
)

func main() {
	otelClient, err := otelconnect.NewClientInterceptor()
	if err != nil {
		log.Fatal(err)
	}

	client := greetv1connect.NewGreetServiceClient(
		connect.NewClient(
			connecthttp.NewTransport(http.DefaultClient, "http://localhost:8080", connecthttp.WithGRPC()),
			otelClient,
		),
	)
	res, err := client.Version(
		context.Background(),
		&greetv1.VersionRequest{},
	)
	if err != nil {
		log.Println(connect.CodeOf(err))
		if connectErr := new(connect.Error); errors.As(err, &connectErr) {
			log.Println(connectErr.Message())
			log.Println(connectErr.Details())
		}
	}
	log.Println(res)
}
