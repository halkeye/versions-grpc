package streaming

import (
	"context"

	"connectrpc.com/connect/v2"
	slogctx "github.com/veqryn/slog-context"
	"google.golang.org/protobuf/proto"
)

type sender[M proto.Message] interface {
	Send(res M) error
}

func ChanSend[M proto.Message](ctx context.Context, streamSender sender[M]) (func(msg M), func() error) {
	sendCh := make(chan M, 16)
	errCh := make(chan error, 1)

	go func() {
		for msg := range sendCh {
			slogctx.Debug(ctx, "sending", "msg", msg)
			if err := streamSender.Send(msg); err != nil {
				select {
				case errCh <- err:
				default:
				}
				return
			}
		}
		errCh <- nil
	}()

	done := func() error {
		close(sendCh)

		// 3. Wait for either a send error, client disconnect, or clean completion
		select {
		case err := <-errCh:
			if err != nil {
				return connect.NewError(connect.CodeInternal, "something went wrong").WithCause(err)
			}
			return nil
		case <-ctx.Done():
			return connect.NewError(connect.CodeInternal, "ctx done").WithCause(ctx.Err())
		}
	}

	send := func(msg M) {
		select {
		case sendCh <- msg:
		case <-ctx.Done():
			// Client disconnected or request canceled; exit without blocking
		}
	}

	return send, done
}
