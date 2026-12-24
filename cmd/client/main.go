// Package main is the main client binary
package main

import (
	"context"
	"errors"
	"log"
	"net/http"

	versionsv1 "example/gen/versions/v1"
	"example/gen/versions/v1/versionsv1connect"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"connectrpc.com/otelconnect"
)

func main() {
	otelClient, err := otelconnect.NewClientInterceptor()
	if err != nil {
		log.Fatal(err)
	}

	client := versionsv1connect.NewVersionsServiceClient(
		connect.NewClient(
			connecthttp.NewTransport(http.DefaultClient, "http://localhost:8080", connecthttp.WithGRPC()),
			otelClient,
		),
	)
	res, err := client.Version(
		context.Background(),
		&versionsv1.VersionRequest{},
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
