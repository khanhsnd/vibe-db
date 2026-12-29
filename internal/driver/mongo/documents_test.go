package mongo

import (
	"testing"

	"go.mongodb.org/mongo-driver/v2/bson"
	mgo "go.mongodb.org/mongo-driver/v2/mongo"

	"github.com/khanhsnd/vibe-db/internal/driver"
)

// A streamed query's header grows with its documents: a field first met late joins at the end, so
// the rows already handed over keep their places.
func TestAStreamedQueryShowsAFieldTheSampleMissed(t *testing.T) {
	cursor, err := mgo.NewCursorFromDocuments([]any{
		bson.D{{Key: "_id", Value: 1}, {Key: "a", Value: nil}},
		bson.D{{Key: "_id", Value: 2}, {Key: "late", Value: "x"}, {Key: "a", Value: "y"}},
	}, nil, nil)
	if err != nil {
		t.Fatal(err)
	}

	var header []driver.Column
	rows := [][]*string{}
	read, err := collect(t.Context(), cursor, nil, 0, &driver.RowStream{
		Columns: func(columns []driver.Column) { header = columns },
		Rows:    func(batch [][]*string) { rows = append(rows, batch...) },
		Counted: func(int) {},
	})
	if err != nil {
		t.Fatal(err)
	}

	names := ""
	for _, one := range header {
		names += one.Name + ":" + one.Type + " "
	}
	if names != "_id:int a:string late:string " || len(read.Columns) != 3 {
		t.Errorf("header = %s", names)
	}
	if len(rows) != 2 || len(rows[0]) != 2 || len(rows[1]) != 3 || len(read.Rows) != 0 {
		t.Errorf("rows = %v", rows)
	}
}
