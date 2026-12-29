export namespace app {
	
	export class AccountAttribute {
	    name: string;
	    label: string;
	    kind: string;
	    choices: string[];
	    help: string;
	
	    static createFrom(source: any = {}) {
	        return new AccountAttribute(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.label = source["label"];
	        this.kind = source["kind"];
	        this.choices = source["choices"];
	        this.help = source["help"];
	    }
	}
	export class Grant {
	    level: string;
	    database: string;
	    schema: string;
	    object: string;
	    columns: string[];
	    privilege: string;
	    grantable: boolean;
	    denied: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Grant(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.level = source["level"];
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.object = source["object"];
	        this.columns = source["columns"];
	        this.privilege = source["privilege"];
	        this.grantable = source["grantable"];
	        this.denied = source["denied"];
	    }
	}
	export class AccountRef {
	    name: string;
	    host: string;
	    database: string;
	
	    static createFrom(source: any = {}) {
	        return new AccountRef(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.host = source["host"];
	        this.database = source["database"];
	    }
	}
	export class AccountChangeInput {
	    kind: string;
	    account: AccountRef;
	    name: string;
	    password: string;
	    attributes: Record<string, string>;
	    grant: Grant;
	    role: string;
	
	    static createFrom(source: any = {}) {
	        return new AccountChangeInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.account = this.convertValues(source["account"], AccountRef);
	        this.name = source["name"];
	        this.password = source["password"];
	        this.attributes = source["attributes"];
	        this.grant = this.convertValues(source["grant"], Grant);
	        this.role = source["role"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class AccountDetail {
	    name: string;
	    host: string;
	    database: string;
	    role: boolean;
	    attributes: Record<string, string>;
	    grants: Grant[];
	    roles: string[];
	    source: string[];
	
	    static createFrom(source: any = {}) {
	        return new AccountDetail(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.host = source["host"];
	        this.database = source["database"];
	        this.role = source["role"];
	        this.attributes = source["attributes"];
	        this.grants = this.convertValues(source["grants"], Grant);
	        this.roles = source["roles"];
	        this.source = source["source"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class TableColumn {
	    name: string;
	    type: string;
	    fullType: string;
	    nullable: boolean;
	    primaryKey: boolean;
	    default?: string;
	    comment: string;
	
	    static createFrom(source: any = {}) {
	        return new TableColumn(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.type = source["type"];
	        this.fullType = source["fullType"];
	        this.nullable = source["nullable"];
	        this.primaryKey = source["primaryKey"];
	        this.default = source["default"];
	        this.comment = source["comment"];
	    }
	}
	export class AccountList {
	    columns: TableColumn[];
	    rows: string[][];
	    refs: AccountRef[];
	
	    static createFrom(source: any = {}) {
	        return new AccountList(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.columns = this.convertValues(source["columns"], TableColumn);
	        this.rows = source["rows"];
	        this.refs = this.convertValues(source["refs"], AccountRef);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class PrivilegeSet {
	    level: string;
	    names: string[];
	
	    static createFrom(source: any = {}) {
	        return new PrivilegeSet(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.level = source["level"];
	        this.names = source["names"];
	    }
	}
	export class AccountOptions {
	    attributes: AccountAttribute[];
	    privileges: PrivilegeSet[];
	    roles: string[];
	    hosts: string[];
	    databases: string[];
	
	    static createFrom(source: any = {}) {
	        return new AccountOptions(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.attributes = this.convertValues(source["attributes"], AccountAttribute);
	        this.privileges = this.convertValues(source["privileges"], PrivilegeSet);
	        this.roles = source["roles"];
	        this.hosts = source["hosts"];
	        this.databases = source["databases"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class AccountPreview {
	    statements: string[];
	    hazard: string;
	    confirm: boolean;
	
	    static createFrom(source: any = {}) {
	        return new AccountPreview(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.statements = source["statements"];
	        this.hazard = source["hazard"];
	        this.confirm = source["confirm"];
	    }
	}
	
	export class Backup {
	    name: string;
	    path: string;
	    modifiedAt: string;
	    size: number;
	    comment: string;
	    tables: string[];
	
	    static createFrom(source: any = {}) {
	        return new Backup(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.path = source["path"];
	        this.modifiedAt = source["modifiedAt"];
	        this.size = source["size"];
	        this.comment = source["comment"];
	        this.tables = source["tables"];
	    }
	}
	export class BackupInput {
	    database: string;
	    schema: string;
	    tables: string[];
	    withStructure: boolean;
	    withData: boolean;
	    comment: string;
	
	    static createFrom(source: any = {}) {
	        return new BackupInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.tables = source["tables"];
	        this.withStructure = source["withStructure"];
	        this.withData = source["withData"];
	        this.comment = source["comment"];
	    }
	}
	export class TransferMessage {
	    text: string;
	    error: boolean;
	
	    static createFrom(source: any = {}) {
	        return new TransferMessage(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.text = source["text"];
	        this.error = source["error"];
	    }
	}
	export class BackupResult {
	    name: string;
	    path: string;
	    failed: number;
	    elapsedMs: number;
	    messages: TransferMessage[];
	
	    static createFrom(source: any = {}) {
	        return new BackupResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.path = source["path"];
	        this.failed = source["failed"];
	        this.elapsedMs = source["elapsedMs"];
	        this.messages = this.convertValues(source["messages"], TransferMessage);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class BucketRow {
	    name: string;
	    createdAt: string;
	    region: string;
	
	    static createFrom(source: any = {}) {
	        return new BucketRow(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.createdAt = source["createdAt"];
	        this.region = source["region"];
	    }
	}
	export class CellEditInput {
	    database: string;
	    schema: string;
	    table: string;
	    column: string;
	    value?: string;
	    key: Record<string, string>;
	    valueType: string;
	
	    static createFrom(source: any = {}) {
	        return new CellEditInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.table = source["table"];
	        this.column = source["column"];
	        this.value = source["value"];
	        this.key = source["key"];
	        this.valueType = source["valueType"];
	    }
	}
	export class ColumnInput {
	    name: string;
	    type: string;
	    nullable: boolean;
	    default?: string;
	    primaryKey: boolean;
	    comment: string;
	
	    static createFrom(source: any = {}) {
	        return new ColumnInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.type = source["type"];
	        this.nullable = source["nullable"];
	        this.default = source["default"];
	        this.primaryKey = source["primaryKey"];
	        this.comment = source["comment"];
	    }
	}
	export class ColumnValuesInput {
	    database: string;
	    schema: string;
	    table: string;
	    column: string;
	
	    static createFrom(source: any = {}) {
	        return new ColumnValuesInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.table = source["table"];
	        this.column = source["column"];
	    }
	}
	export class CompareSide {
	    sessionId: string;
	    database: string;
	    schema: string;
	    table: string;
	
	    static createFrom(source: any = {}) {
	        return new CompareSide(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.sessionId = source["sessionId"];
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.table = source["table"];
	    }
	}
	export class CopyResult {
	    objects: number;
	    bytes: number;
	
	    static createFrom(source: any = {}) {
	        return new CopyResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.objects = source["objects"];
	        this.bytes = source["bytes"];
	    }
	}
	export class RowDiff {
	    status: string;
	    key: string[];
	    left: string[];
	    right: string[];
	    differs: boolean[];
	
	    static createFrom(source: any = {}) {
	        return new RowDiff(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.status = source["status"];
	        this.key = source["key"];
	        this.left = source["left"];
	        this.right = source["right"];
	        this.differs = source["differs"];
	    }
	}
	export class DataDiff {
	    key: string[];
	    keyDeclared: boolean;
	    columns: TableColumn[];
	    leftOnly: string[];
	    rightOnly: string[];
	    rows: RowDiff[];
	    leftRows: number;
	    rightRows: number;
	    leftTruncated: boolean;
	    rightTruncated: boolean;
	
	    static createFrom(source: any = {}) {
	        return new DataDiff(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.keyDeclared = source["keyDeclared"];
	        this.columns = this.convertValues(source["columns"], TableColumn);
	        this.leftOnly = source["leftOnly"];
	        this.rightOnly = source["rightOnly"];
	        this.rows = this.convertValues(source["rows"], RowDiff);
	        this.leftRows = source["leftRows"];
	        this.rightRows = source["rightRows"];
	        this.leftTruncated = source["leftTruncated"];
	        this.rightTruncated = source["rightTruncated"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class DatabaseOptions {
	    owners: string[];
	    templates: string[];
	    encodings: string[];
	    collations: string[];
	    tablespaces: string[];
	    extensions: string[];
	
	    static createFrom(source: any = {}) {
	        return new DatabaseOptions(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.owners = source["owners"];
	        this.templates = source["templates"];
	        this.encodings = source["encodings"];
	        this.collations = source["collations"];
	        this.tablespaces = source["tablespaces"];
	        this.extensions = source["extensions"];
	    }
	}
	export class DatabaseSpecInput {
	    name: string;
	    firstCollection: string;
	    owner: string;
	    template: string;
	    encoding: string;
	    collation: string;
	    ctype: string;
	    tablespace: string;
	    connectionLimit: number;
	    allowConnections: boolean;
	    isTemplate: boolean;
	    comment: string;
	    extensions: string[];
	
	    static createFrom(source: any = {}) {
	        return new DatabaseSpecInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.firstCollection = source["firstCollection"];
	        this.owner = source["owner"];
	        this.template = source["template"];
	        this.encoding = source["encoding"];
	        this.collation = source["collation"];
	        this.ctype = source["ctype"];
	        this.tablespace = source["tablespace"];
	        this.connectionLimit = source["connectionLimit"];
	        this.allowConnections = source["allowConnections"];
	        this.isTemplate = source["isTemplate"];
	        this.comment = source["comment"];
	        this.extensions = source["extensions"];
	    }
	}
	export class DownloadObject {
	    key: string;
	    size: number;
	    etag: string;
	    modifiedAt: string;
	
	    static createFrom(source: any = {}) {
	        return new DownloadObject(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.size = source["size"];
	        this.etag = source["etag"];
	        this.modifiedAt = source["modifiedAt"];
	    }
	}
	export class DownloadInput {
	    bucket: string;
	    keys: DownloadObject[];
	    prefixes: string[];
	    into: string;
	    under: string;
	    collision: string;
	
	    static createFrom(source: any = {}) {
	        return new DownloadInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.bucket = source["bucket"];
	        this.keys = this.convertValues(source["keys"], DownloadObject);
	        this.prefixes = source["prefixes"];
	        this.into = source["into"];
	        this.under = source["under"];
	        this.collision = source["collision"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class DumpSelection {
	    database: string;
	    schema: string;
	    tables: string[];
	    all: boolean;
	
	    static createFrom(source: any = {}) {
	        return new DumpSelection(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.tables = source["tables"];
	        this.all = source["all"];
	    }
	}
	export class DumpInput {
	    database: string;
	    schema: string;
	    table: string;
	    selections: DumpSelection[];
	    withData: boolean;
	
	    static createFrom(source: any = {}) {
	        return new DumpInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.table = source["table"];
	        this.selections = this.convertValues(source["selections"], DumpSelection);
	        this.withData = source["withData"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class ExportInput {
	    format: string;
	    table: string;
	    columns: string[];
	    rows: string[][];
	
	    static createFrom(source: any = {}) {
	        return new ExportInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.format = source["format"];
	        this.table = source["table"];
	        this.columns = source["columns"];
	        this.rows = source["rows"];
	    }
	}
	export class TransferOptions {
	    encoding: string;
	    delimiter: string;
	    qualifier: string;
	    widths: number[];
	    headerRow: boolean;
	    skip: number;
	    limit: number;
	    emptyIsNull: boolean;
	    null: string;
	    sheet: string;
	
	    static createFrom(source: any = {}) {
	        return new TransferOptions(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.encoding = source["encoding"];
	        this.delimiter = source["delimiter"];
	        this.qualifier = source["qualifier"];
	        this.widths = source["widths"];
	        this.headerRow = source["headerRow"];
	        this.skip = source["skip"];
	        this.limit = source["limit"];
	        this.emptyIsNull = source["emptyIsNull"];
	        this.null = source["null"];
	        this.sheet = source["sheet"];
	    }
	}
	export class ExportJobInput {
	    database: string;
	    schema: string;
	    runId: string;
	    format: string;
	    tables: string[];
	    folder: string;
	    options: TransferOptions;
	    maxRows: number;
	
	    static createFrom(source: any = {}) {
	        return new ExportJobInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.runId = source["runId"];
	        this.format = source["format"];
	        this.tables = source["tables"];
	        this.folder = source["folder"];
	        this.options = this.convertValues(source["options"], TransferOptions);
	        this.maxRows = source["maxRows"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ExportedFile {
	    table: string;
	    path: string;
	    rows: number;
	    error: string;
	
	    static createFrom(source: any = {}) {
	        return new ExportedFile(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.table = source["table"];
	        this.path = source["path"];
	        this.rows = source["rows"];
	        this.error = source["error"];
	    }
	}
	export class ExportJobResult {
	    files: ExportedFile[];
	    rows: number;
	    failed: number;
	    elapsedMs: number;
	    messages: TransferMessage[];
	
	    static createFrom(source: any = {}) {
	        return new ExportJobResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.files = this.convertValues(source["files"], ExportedFile);
	        this.rows = source["rows"];
	        this.failed = source["failed"];
	        this.elapsedMs = source["elapsedMs"];
	        this.messages = this.convertValues(source["messages"], TransferMessage);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class FieldDiff {
	    name: string;
	    status: string;
	    differs: string[];
	    left?: TableColumn;
	    right?: TableColumn;
	
	    static createFrom(source: any = {}) {
	        return new FieldDiff(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.status = source["status"];
	        this.differs = source["differs"];
	        this.left = this.convertValues(source["left"], TableColumn);
	        this.right = this.convertValues(source["right"], TableColumn);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class FieldMapping {
	    source: string;
	    target: string;
	    key: boolean;
	
	    static createFrom(source: any = {}) {
	        return new FieldMapping(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.source = source["source"];
	        this.target = source["target"];
	        this.key = source["key"];
	    }
	}
	export class ForeignKeyInfo {
	    name: string;
	    columns: string[];
	    referencedSchema: string;
	    referencedTable: string;
	    referencedColumns: string[];
	    onUpdate: string;
	    onDelete: string;
	
	    static createFrom(source: any = {}) {
	        return new ForeignKeyInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.columns = source["columns"];
	        this.referencedSchema = source["referencedSchema"];
	        this.referencedTable = source["referencedTable"];
	        this.referencedColumns = source["referencedColumns"];
	        this.onUpdate = source["onUpdate"];
	        this.onDelete = source["onDelete"];
	    }
	}
	export class ForeignKeyDiff {
	    name: string;
	    status: string;
	    differs: string[];
	    left?: ForeignKeyInfo;
	    right?: ForeignKeyInfo;
	
	    static createFrom(source: any = {}) {
	        return new ForeignKeyDiff(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.status = source["status"];
	        this.differs = source["differs"];
	        this.left = this.convertValues(source["left"], ForeignKeyInfo);
	        this.right = this.convertValues(source["right"], ForeignKeyInfo);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class ForeignKeyInput {
	    name: string;
	    columns: string[];
	    referencedSchema: string;
	    referencedTable: string;
	    referencedColumns: string[];
	    onUpdate: string;
	    onDelete: string;
	
	    static createFrom(source: any = {}) {
	        return new ForeignKeyInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.columns = source["columns"];
	        this.referencedSchema = source["referencedSchema"];
	        this.referencedTable = source["referencedTable"];
	        this.referencedColumns = source["referencedColumns"];
	        this.onUpdate = source["onUpdate"];
	        this.onDelete = source["onDelete"];
	    }
	}
	
	export class HistoryEntry {
	    database: string;
	    schema: string;
	    profileId: string;
	    sql: string;
	    rows: number;
	    rowsAffected: number;
	    elapsedMs: number;
	    errorCode: string;
	    error: string;
	    runs: number;
	    ranAt: number;
	
	    static createFrom(source: any = {}) {
	        return new HistoryEntry(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.profileId = source["profileId"];
	        this.sql = source["sql"];
	        this.rows = source["rows"];
	        this.rowsAffected = source["rowsAffected"];
	        this.elapsedMs = source["elapsedMs"];
	        this.errorCode = source["errorCode"];
	        this.error = source["error"];
	        this.runs = source["runs"];
	        this.ranAt = source["ranAt"];
	    }
	}
	export class ImportInput {
	    database: string;
	    schema: string;
	    format: string;
	    path: string;
	    options: TransferOptions;
	    runId: string;
	    table: string;
	    mode: string;
	    mappings: FieldMapping[];
	    batch: number;
	    continueOnError: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ImportInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.format = source["format"];
	        this.path = source["path"];
	        this.options = this.convertValues(source["options"], TransferOptions);
	        this.runId = source["runId"];
	        this.table = source["table"];
	        this.mode = source["mode"];
	        this.mappings = this.convertValues(source["mappings"], FieldMapping);
	        this.batch = source["batch"];
	        this.continueOnError = source["continueOnError"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ImportPreview {
	    columns: string[];
	    rows: string[][];
	
	    static createFrom(source: any = {}) {
	        return new ImportPreview(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.columns = source["columns"];
	        this.rows = source["rows"];
	    }
	}
	export class ImportResult {
	    read: number;
	    statements: number;
	    written: number;
	    failed: number;
	    elapsedMs: number;
	    messages: TransferMessage[];
	
	    static createFrom(source: any = {}) {
	        return new ImportResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.read = source["read"];
	        this.statements = source["statements"];
	        this.written = source["written"];
	        this.failed = source["failed"];
	        this.elapsedMs = source["elapsedMs"];
	        this.messages = this.convertValues(source["messages"], TransferMessage);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ImportReview {
	    hazard: string;
	    confirm: boolean;
	    environment: string;
	    statement: string;
	
	    static createFrom(source: any = {}) {
	        return new ImportReview(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.hazard = source["hazard"];
	        this.confirm = source["confirm"];
	        this.environment = source["environment"];
	        this.statement = source["statement"];
	    }
	}
	export class ImportSource {
	    format: string;
	    path: string;
	    options: TransferOptions;
	
	    static createFrom(source: any = {}) {
	        return new ImportSource(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.format = source["format"];
	        this.path = source["path"];
	        this.options = this.convertValues(source["options"], TransferOptions);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class IndexInfo {
	    name: string;
	    columns: string[];
	    unique: boolean;
	    primary: boolean;
	    method: string;
	
	    static createFrom(source: any = {}) {
	        return new IndexInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.columns = source["columns"];
	        this.unique = source["unique"];
	        this.primary = source["primary"];
	        this.method = source["method"];
	    }
	}
	export class IndexDiff {
	    name: string;
	    status: string;
	    differs: string[];
	    left?: IndexInfo;
	    right?: IndexInfo;
	
	    static createFrom(source: any = {}) {
	        return new IndexDiff(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.status = source["status"];
	        this.differs = source["differs"];
	        this.left = this.convertValues(source["left"], IndexInfo);
	        this.right = this.convertValues(source["right"], IndexInfo);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class IndexInput {
	    name: string;
	    columns: string[];
	    unique: boolean;
	    method: string;
	
	    static createFrom(source: any = {}) {
	        return new IndexInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.columns = source["columns"];
	        this.unique = source["unique"];
	        this.method = source["method"];
	    }
	}
	export class ListObjectsInput {
	    bucket: string;
	    prefix: string;
	    token: string;
	    limit: number;
	    flat: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ListObjectsInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.bucket = source["bucket"];
	        this.prefix = source["prefix"];
	        this.token = source["token"];
	        this.limit = source["limit"];
	        this.flat = source["flat"];
	    }
	}
	export class LogEntry {
	    database: string;
	    schema: string;
	    seq: number;
	    ranAt: number;
	    connection: string;
	    engine: string;
	    sql: string;
	    elapsedMs: number;
	    error: string;
	
	    static createFrom(source: any = {}) {
	        return new LogEntry(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.seq = source["seq"];
	        this.ranAt = source["ranAt"];
	        this.connection = source["connection"];
	        this.engine = source["engine"];
	        this.sql = source["sql"];
	        this.elapsedMs = source["elapsedMs"];
	        this.error = source["error"];
	    }
	}
	export class Namespace {
	    database: string;
	    schema: string;
	
	    static createFrom(source: any = {}) {
	        return new Namespace(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	    }
	}
	export class ObjectDetail {
	    key: string;
	    size: number;
	    modifiedAt: string;
	    etag: string;
	    storageClass: string;
	    contentType: string;
	    verifiable: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ObjectDetail(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.size = source["size"];
	        this.modifiedAt = source["modifiedAt"];
	        this.etag = source["etag"];
	        this.storageClass = source["storageClass"];
	        this.contentType = source["contentType"];
	        this.verifiable = source["verifiable"];
	    }
	}
	export class ObjectHeader {
	    name: string;
	    value: string;
	
	    static createFrom(source: any = {}) {
	        return new ObjectHeader(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.value = source["value"];
	    }
	}
	export class ObjectFacts {
	    detail: ObjectDetail;
	    headers: ObjectHeader[];
	    metadata: ObjectHeader[];
	    settable: string[];
	
	    static createFrom(source: any = {}) {
	        return new ObjectFacts(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.detail = this.convertValues(source["detail"], ObjectDetail);
	        this.headers = this.convertValues(source["headers"], ObjectHeader);
	        this.metadata = this.convertValues(source["metadata"], ObjectHeader);
	        this.settable = source["settable"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class ObjectLogEntry {
	    at: string;
	    action: string;
	    key: string;
	    outcome: string;
	    detail: string;
	    ms: number;
	
	    static createFrom(source: any = {}) {
	        return new ObjectLogEntry(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.at = source["at"];
	        this.action = source["action"];
	        this.key = source["key"];
	        this.outcome = source["outcome"];
	        this.detail = source["detail"];
	        this.ms = source["ms"];
	    }
	}
	export class ObjectRow {
	    key: string;
	    name: string;
	    folder: boolean;
	    size: number;
	    modifiedAt: string;
	    etag: string;
	    storageClass: string;
	
	    static createFrom(source: any = {}) {
	        return new ObjectRow(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.name = source["name"];
	        this.folder = source["folder"];
	        this.size = source["size"];
	        this.modifiedAt = source["modifiedAt"];
	        this.etag = source["etag"];
	        this.storageClass = source["storageClass"];
	    }
	}
	export class ObjectPage {
	    bucket: string;
	    prefix: string;
	    rows: ObjectRow[];
	    next: string;
	    folders: number;
	    objects: number;
	    bytes: number;
	
	    static createFrom(source: any = {}) {
	        return new ObjectPage(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.bucket = source["bucket"];
	        this.prefix = source["prefix"];
	        this.rows = this.convertValues(source["rows"], ObjectRow);
	        this.next = source["next"];
	        this.folders = source["folders"];
	        this.objects = source["objects"];
	        this.bytes = source["bytes"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ObjectPermission {
	    grantee: string;
	    kind: string;
	    allow: string;
	
	    static createFrom(source: any = {}) {
	        return new ObjectPermission(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.grantee = source["grantee"];
	        this.kind = source["kind"];
	        this.allow = source["allow"];
	    }
	}
	export class ObjectPermissions {
	    owner: string;
	    grants: ObjectPermission[];
	    public: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ObjectPermissions(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.owner = source["owner"];
	        this.grants = this.convertValues(source["grants"], ObjectPermission);
	        this.public = source["public"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ObjectPreview {
	    key: string;
	    contentType: string;
	    size: number;
	    text: string;
	    data: string;
	    truncated: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ObjectPreview(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.contentType = source["contentType"];
	        this.size = source["size"];
	        this.text = source["text"];
	        this.data = source["data"];
	        this.truncated = source["truncated"];
	    }
	}
	
	export class ObjectRule {
	    verb: string;
	    hazard: string;
	    confirm: boolean;
	    refused: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ObjectRule(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.verb = source["verb"];
	        this.hazard = source["hazard"];
	        this.confirm = source["confirm"];
	        this.refused = source["refused"];
	    }
	}
	export class ObjectRules {
	    upload: ObjectRule;
	    delete: ObjectRule;
	    deleteFolder: ObjectRule;
	    emptyBucket: ObjectRule;
	    deleteBucket: ObjectRule;
	    copy: ObjectRule;
	    move: ObjectRule;
	    createBucket: ObjectRule;
	    headers: ObjectRule;
	
	    static createFrom(source: any = {}) {
	        return new ObjectRules(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.upload = this.convertValues(source["upload"], ObjectRule);
	        this.delete = this.convertValues(source["delete"], ObjectRule);
	        this.deleteFolder = this.convertValues(source["deleteFolder"], ObjectRule);
	        this.emptyBucket = this.convertValues(source["emptyBucket"], ObjectRule);
	        this.deleteBucket = this.convertValues(source["deleteBucket"], ObjectRule);
	        this.copy = this.convertValues(source["copy"], ObjectRule);
	        this.move = this.convertValues(source["move"], ObjectRule);
	        this.createBucket = this.convertValues(source["createBucket"], ObjectRule);
	        this.headers = this.convertValues(source["headers"], ObjectRule);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ObjectSearchResult {
	    rows: ObjectRow[];
	    scanned: number;
	    prefix: string;
	    whole: boolean;
	    more: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ObjectSearchResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.rows = this.convertValues(source["rows"], ObjectRow);
	        this.scanned = source["scanned"];
	        this.prefix = source["prefix"];
	        this.whole = source["whole"];
	        this.more = source["more"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ObjectTag {
	    name: string;
	    value: string;
	
	    static createFrom(source: any = {}) {
	        return new ObjectTag(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.value = source["value"];
	    }
	}
	export class ObjectVersion {
	    versionId: string;
	    latest: boolean;
	    deleted: boolean;
	    size: number;
	    modifiedAt: string;
	    etag: string;
	    storageClass: string;
	
	    static createFrom(source: any = {}) {
	        return new ObjectVersion(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.versionId = source["versionId"];
	        this.latest = source["latest"];
	        this.deleted = source["deleted"];
	        this.size = source["size"];
	        this.modifiedAt = source["modifiedAt"];
	        this.etag = source["etag"];
	        this.storageClass = source["storageClass"];
	    }
	}
	export class TriggerInfo {
	    name: string;
	    table: string;
	
	    static createFrom(source: any = {}) {
	        return new TriggerInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.table = source["table"];
	    }
	}
	export class RoutineInfo {
	    name: string;
	    procedure: boolean;
	    arguments: string;
	
	    static createFrom(source: any = {}) {
	        return new RoutineInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.procedure = source["procedure"];
	        this.arguments = source["arguments"];
	    }
	}
	export class Objects {
	    tables: string[];
	    views: string[];
	    routines: RoutineInfo[];
	    triggers: TriggerInfo[];
	    materializedViews: string[];
	    sequences: string[];
	    events: string[];
	    keyCount: number;
	
	    static createFrom(source: any = {}) {
	        return new Objects(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.tables = source["tables"];
	        this.views = source["views"];
	        this.routines = this.convertValues(source["routines"], RoutineInfo);
	        this.triggers = this.convertValues(source["triggers"], TriggerInfo);
	        this.materializedViews = source["materializedViews"];
	        this.sequences = source["sequences"];
	        this.events = source["events"];
	        this.keyCount = source["keyCount"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class PartitionInfo {
	    name: string;
	    method: string;
	    expression: string;
	    bounds: string;
	    rows?: number;
	
	    static createFrom(source: any = {}) {
	        return new PartitionInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.method = source["method"];
	        this.expression = source["expression"];
	        this.bounds = source["bounds"];
	        this.rows = source["rows"];
	    }
	}
	export class PartitionInput {
	    name: string;
	    bounds: string;
	
	    static createFrom(source: any = {}) {
	        return new PartitionInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.bounds = source["bounds"];
	    }
	}
	export class PlanFact {
	    label: string;
	    value: string;
	
	    static createFrom(source: any = {}) {
	        return new PlanFact(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.label = source["label"];
	        this.value = source["value"];
	    }
	}
	export class PlanNode {
	    type: string;
	    detail: string;
	    depth: number;
	    rows: number;
	    cost: number;
	    selfCost: number;
	
	    static createFrom(source: any = {}) {
	        return new PlanNode(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.type = source["type"];
	        this.detail = source["detail"];
	        this.depth = source["depth"];
	        this.rows = source["rows"];
	        this.cost = source["cost"];
	        this.selfCost = source["selfCost"];
	    }
	}
	
	export class ProcessRef {
	    id: string;
	    serial: string;
	    own: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ProcessRef(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.serial = source["serial"];
	        this.own = source["own"];
	    }
	}
	export class ProcessKillInput {
	    process: ProcessRef;
	    action: string;
	
	    static createFrom(source: any = {}) {
	        return new ProcessKillInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.process = this.convertValues(source["process"], ProcessRef);
	        this.action = source["action"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ProcessList {
	    columns: TableColumn[];
	    rows: string[][];
	    refs: ProcessRef[];
	
	    static createFrom(source: any = {}) {
	        return new ProcessList(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.columns = this.convertValues(source["columns"], TableColumn);
	        this.rows = source["rows"];
	        this.refs = this.convertValues(source["refs"], ProcessRef);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ProcessPreview {
	    statements: string[];
	    hazard: string;
	    confirm: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ProcessPreview(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.statements = source["statements"];
	        this.hazard = source["hazard"];
	        this.confirm = source["confirm"];
	    }
	}
	
	export class ProxySettings {
	    enabled: boolean;
	    kind: string;
	    host: string;
	    port: number;
	    user: string;
	
	    static createFrom(source: any = {}) {
	        return new ProxySettings(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.enabled = source["enabled"];
	        this.kind = source["kind"];
	        this.host = source["host"];
	        this.port = source["port"];
	        this.user = source["user"];
	    }
	}
	export class SSHSettings {
	    enabled: boolean;
	    host: string;
	    port: number;
	    user: string;
	    auth: string;
	    keyPath: string;
	    knownHosts: string;
	    strictHostKey: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SSHSettings(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.enabled = source["enabled"];
	        this.host = source["host"];
	        this.port = source["port"];
	        this.user = source["user"];
	        this.auth = source["auth"];
	        this.keyPath = source["keyPath"];
	        this.knownHosts = source["knownHosts"];
	        this.strictHostKey = source["strictHostKey"];
	    }
	}
	export class TLSSettings {
	    mode: string;
	    rootCert: string;
	    clientCert: string;
	    clientKey: string;
	    serverName: string;
	
	    static createFrom(source: any = {}) {
	        return new TLSSettings(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.mode = source["mode"];
	        this.rootCert = source["rootCert"];
	        this.clientCert = source["clientCert"];
	        this.clientKey = source["clientKey"];
	        this.serverName = source["serverName"];
	    }
	}
	export class Profile {
	    id: string;
	    name: string;
	    engine: string;
	    environment: string;
	    colour: string;
	    access: string;
	    mcp: boolean;
	    host: string;
	    port: number;
	    user: string;
	    database: string;
	    auth: string;
	    region: string;
	    tls: TLSSettings;
	    ssh: SSHSettings;
	    proxy: ProxySettings;
	    savePassword: boolean;
	    hasPassword: boolean;
	    hasSshSecret: boolean;
	    hasProxySecret: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Profile(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.engine = source["engine"];
	        this.environment = source["environment"];
	        this.colour = source["colour"];
	        this.access = source["access"];
	        this.mcp = source["mcp"];
	        this.host = source["host"];
	        this.port = source["port"];
	        this.user = source["user"];
	        this.database = source["database"];
	        this.auth = source["auth"];
	        this.region = source["region"];
	        this.tls = this.convertValues(source["tls"], TLSSettings);
	        this.ssh = this.convertValues(source["ssh"], SSHSettings);
	        this.proxy = this.convertValues(source["proxy"], ProxySettings);
	        this.savePassword = source["savePassword"];
	        this.hasPassword = source["hasPassword"];
	        this.hasSshSecret = source["hasSshSecret"];
	        this.hasProxySecret = source["hasProxySecret"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ProfileChangeInput {
	    action: string;
	    thresholdMs: number;
	
	    static createFrom(source: any = {}) {
	        return new ProfileChangeInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.action = source["action"];
	        this.thresholdMs = source["thresholdMs"];
	    }
	}
	export class ProfileFact {
	    label: string;
	    value: string;
	
	    static createFrom(source: any = {}) {
	        return new ProfileFact(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.label = source["label"];
	        this.value = source["value"];
	    }
	}
	export class ProfileConfig {
	    enabled: boolean;
	    thresholdMs: number;
	    configurable: boolean;
	    ready: boolean;
	    reason: string;
	    detail: ProfileFact[];
	
	    static createFrom(source: any = {}) {
	        return new ProfileConfig(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.enabled = source["enabled"];
	        this.thresholdMs = source["thresholdMs"];
	        this.configurable = source["configurable"];
	        this.ready = source["ready"];
	        this.reason = source["reason"];
	        this.detail = this.convertValues(source["detail"], ProfileFact);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class ProfileInput {
	    id: string;
	    name: string;
	    engine: string;
	    environment: string;
	    colour: string;
	    access: string;
	    mcp: boolean;
	    host: string;
	    port: number;
	    user: string;
	    password: string;
	    database: string;
	    auth: string;
	    region: string;
	    tls: TLSSettings;
	    ssh: SSHSettings;
	    proxy: ProxySettings;
	    sshSecret: string;
	    proxySecret: string;
	    savePassword: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ProfileInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.engine = source["engine"];
	        this.environment = source["environment"];
	        this.colour = source["colour"];
	        this.access = source["access"];
	        this.mcp = source["mcp"];
	        this.host = source["host"];
	        this.port = source["port"];
	        this.user = source["user"];
	        this.password = source["password"];
	        this.database = source["database"];
	        this.auth = source["auth"];
	        this.region = source["region"];
	        this.tls = this.convertValues(source["tls"], TLSSettings);
	        this.ssh = this.convertValues(source["ssh"], SSHSettings);
	        this.proxy = this.convertValues(source["proxy"], ProxySettings);
	        this.sshSecret = source["sshSecret"];
	        this.proxySecret = source["proxySecret"];
	        this.savePassword = source["savePassword"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ProfilePreview {
	    statements: string[];
	    hazard: string;
	    confirm: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ProfilePreview(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.statements = source["statements"];
	        this.hazard = source["hazard"];
	        this.confirm = source["confirm"];
	    }
	}
	
	export class QueryInput {
	    database: string;
	    schema: string;
	    runId: string;
	    sql: string;
	    maxRows: number;
	    explain: boolean;
	    shorten: boolean;
	    stream: boolean;
	
	    static createFrom(source: any = {}) {
	        return new QueryInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.runId = source["runId"];
	        this.sql = source["sql"];
	        this.maxRows = source["maxRows"];
	        this.explain = source["explain"];
	        this.shorten = source["shorten"];
	        this.stream = source["stream"];
	    }
	}
	export class QueryPlan {
	    columns: TableColumn[];
	    rows: string[][];
	    nodes: PlanNode[];
	    summary: PlanFact[];
	    json: string;
	    costed: boolean;
	
	    static createFrom(source: any = {}) {
	        return new QueryPlan(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.columns = this.convertValues(source["columns"], TableColumn);
	        this.rows = source["rows"];
	        this.nodes = this.convertValues(source["nodes"], PlanNode);
	        this.summary = this.convertValues(source["summary"], PlanFact);
	        this.json = source["json"];
	        this.costed = source["costed"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class QueryResult {
	    database: string;
	    schema: string;
	    columns: TableColumn[];
	    rows: string[][];
	    rowsAffected: number;
	    truncated: boolean;
	    elapsedMs: number;
	    table: string;
	    plan?: QueryPlan;
	
	    static createFrom(source: any = {}) {
	        return new QueryResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.columns = this.convertValues(source["columns"], TableColumn);
	        this.rows = source["rows"];
	        this.rowsAffected = source["rowsAffected"];
	        this.truncated = source["truncated"];
	        this.elapsedMs = source["elapsedMs"];
	        this.table = source["table"];
	        this.plan = this.convertValues(source["plan"], QueryPlan);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class RemoveResult {
	    deleted: number;
	    refused: string[];
	
	    static createFrom(source: any = {}) {
	        return new RemoveResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.deleted = source["deleted"];
	        this.refused = source["refused"];
	    }
	}
	export class RestoreInput {
	    database: string;
	    schema: string;
	    name: string;
	    tables: string[];
	    runId: string;
	
	    static createFrom(source: any = {}) {
	        return new RestoreInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.name = source["name"];
	        this.tables = source["tables"];
	        this.runId = source["runId"];
	    }
	}
	export class RoutineArgInput {
	    name: string;
	    mode: string;
	    type: string;
	    value?: string;
	
	    static createFrom(source: any = {}) {
	        return new RoutineArgInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.mode = source["mode"];
	        this.type = source["type"];
	        this.value = source["value"];
	    }
	}
	export class SourceRef {
	    kind: string;
	    name: string;
	    arguments: string;
	    table: string;
	
	    static createFrom(source: any = {}) {
	        return new SourceRef(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.name = source["name"];
	        this.arguments = source["arguments"];
	        this.table = source["table"];
	    }
	}
	export class RoutineCallInput {
	    routine: SourceRef;
	    args: RoutineArgInput[];
	
	    static createFrom(source: any = {}) {
	        return new RoutineCallInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.routine = this.convertValues(source["routine"], SourceRef);
	        this.args = this.convertValues(source["args"], RoutineArgInput);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class RoutineParam {
	    name: string;
	    mode: string;
	    type: string;
	
	    static createFrom(source: any = {}) {
	        return new RoutineParam(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.mode = source["mode"];
	        this.type = source["type"];
	    }
	}
	export class RowDeleteInput {
	    database: string;
	    schema: string;
	    table: string;
	    key: Record<string, string>;
	
	    static createFrom(source: any = {}) {
	        return new RowDeleteInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.table = source["table"];
	        this.key = source["key"];
	    }
	}
	
	export class RowValueInput {
	    column: string;
	    value?: string;
	
	    static createFrom(source: any = {}) {
	        return new RowValueInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.column = source["column"];
	        this.value = source["value"];
	    }
	}
	export class RowInsertInput {
	    database: string;
	    schema: string;
	    table: string;
	    values: RowValueInput[];
	
	    static createFrom(source: any = {}) {
	        return new RowInsertInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.table = source["table"];
	        this.values = this.convertValues(source["values"], RowValueInput);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class RowWriteInput {
	    database: string;
	    schema: string;
	    table: string;
	    mode: string;
	    columns: string[];
	    keys: string[];
	    rows: string[][];
	
	    static createFrom(source: any = {}) {
	        return new RowWriteInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.table = source["table"];
	        this.mode = source["mode"];
	        this.columns = source["columns"];
	        this.keys = source["keys"];
	        this.rows = source["rows"];
	    }
	}
	
	export class ScriptFileInput {
	    database: string;
	    schema: string;
	    runId: string;
	    path: string;
	    encoding: string;
	    continueOnError: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ScriptFileInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.runId = source["runId"];
	        this.path = source["path"];
	        this.encoding = source["encoding"];
	        this.continueOnError = source["continueOnError"];
	    }
	}
	export class StatementOutcome {
	    sql: string;
	    rows: number;
	    rowsAffected: number;
	    elapsedMs: number;
	    error: string;
	    errorCode: string;
	
	    static createFrom(source: any = {}) {
	        return new StatementOutcome(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.sql = source["sql"];
	        this.rows = source["rows"];
	        this.rowsAffected = source["rowsAffected"];
	        this.elapsedMs = source["elapsedMs"];
	        this.error = source["error"];
	        this.errorCode = source["errorCode"];
	    }
	}
	export class ScriptFileResult {
	    statements: StatementOutcome[];
	    failed: number;
	    elapsedMs: number;
	
	    static createFrom(source: any = {}) {
	        return new ScriptFileResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.statements = this.convertValues(source["statements"], StatementOutcome);
	        this.failed = source["failed"];
	        this.elapsedMs = source["elapsedMs"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ScriptSpan {
	    start: number;
	    end: number;
	
	    static createFrom(source: any = {}) {
	        return new ScriptSpan(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.start = source["start"];
	        this.end = source["end"];
	    }
	}
	export class ScriptLocal {
	    name: string;
	    start: number;
	    end: number;
	    uses: ScriptSpan[];
	    blocked: string;
	
	    static createFrom(source: any = {}) {
	        return new ScriptLocal(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.start = source["start"];
	        this.end = source["end"];
	        this.uses = this.convertValues(source["uses"], ScriptSpan);
	        this.blocked = source["blocked"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ScriptEdit {
	    start: number;
	    end: number;
	    text: string;
	
	    static createFrom(source: any = {}) {
	        return new ScriptEdit(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.start = source["start"];
	        this.end = source["end"];
	        this.text = source["text"];
	    }
	}
	export class ScriptRename {
	    edits: ScriptEdit[];
	    refusal: string;
	
	    static createFrom(source: any = {}) {
	        return new ScriptRename(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.edits = this.convertValues(source["edits"], ScriptEdit);
	        this.refusal = source["refusal"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ScriptName {
	    start: number;
	    end: number;
	    namespace: string;
	    table: string;
	    column: string;
	    elsewhere: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ScriptName(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.start = source["start"];
	        this.end = source["end"];
	        this.namespace = source["namespace"];
	        this.table = source["table"];
	        this.column = source["column"];
	        this.elsewhere = source["elsewhere"];
	    }
	}
	export class ScriptProblem {
	    start: number;
	    end: number;
	    message: string;
	
	    static createFrom(source: any = {}) {
	        return new ScriptProblem(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.start = source["start"];
	        this.end = source["end"];
	        this.message = source["message"];
	    }
	}
	export class ScriptResult {
	    database: string;
	    schema: string;
	    columns: TableColumn[];
	    rows: string[][];
	    rowsAffected: number;
	    truncated: boolean;
	    elapsedMs: number;
	    table: string;
	    plan?: QueryPlan;
	    statements: StatementOutcome[];
	    set: number;
	
	    static createFrom(source: any = {}) {
	        return new ScriptResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.columns = this.convertValues(source["columns"], TableColumn);
	        this.rows = source["rows"];
	        this.rowsAffected = source["rowsAffected"];
	        this.truncated = source["truncated"];
	        this.elapsedMs = source["elapsedMs"];
	        this.table = source["table"];
	        this.plan = this.convertValues(source["plan"], QueryPlan);
	        this.statements = this.convertValues(source["statements"], StatementOutcome);
	        this.set = source["set"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class StatementReview {
	    start: number;
	    end: number;
	    sql: string;
	    keyword: string;
	    hazard: string;
	    confirm: boolean;
	
	    static createFrom(source: any = {}) {
	        return new StatementReview(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.start = source["start"];
	        this.end = source["end"];
	        this.sql = source["sql"];
	        this.keyword = source["keyword"];
	        this.hazard = source["hazard"];
	        this.confirm = source["confirm"];
	    }
	}
	export class ScriptTable {
	    namespace: string;
	    table: string;
	
	    static createFrom(source: any = {}) {
	        return new ScriptTable(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.namespace = source["namespace"];
	        this.table = source["table"];
	    }
	}
	export class ScriptBareColumn {
	    start: number;
	    end: number;
	    column: string;
	    tables: ScriptTable[];
	    elsewhere: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ScriptBareColumn(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.start = source["start"];
	        this.end = source["end"];
	        this.column = source["column"];
	        this.tables = this.convertValues(source["tables"], ScriptTable);
	        this.elsewhere = source["elsewhere"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ScriptReview {
	    statements: StatementReview[];
	    problems: ScriptProblem[];
	    names: ScriptName[];
	    locals: ScriptLocal[];
	    bare: ScriptBareColumn[];
	    environment: string;
	
	    static createFrom(source: any = {}) {
	        return new ScriptReview(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.statements = this.convertValues(source["statements"], StatementReview);
	        this.problems = this.convertValues(source["problems"], ScriptProblem);
	        this.names = this.convertValues(source["names"], ScriptName);
	        this.locals = this.convertValues(source["locals"], ScriptLocal);
	        this.bare = this.convertValues(source["bare"], ScriptBareColumn);
	        this.environment = source["environment"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class SearchHit {
	    table: string;
	    matches: number;
	    statement: string;
	
	    static createFrom(source: any = {}) {
	        return new SearchHit(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.table = source["table"];
	        this.matches = source["matches"];
	        this.statement = source["statement"];
	    }
	}
	export class SearchInput {
	    database: string;
	    schema: string;
	    runId: string;
	    text: string;
	    scope: string;
	    mode: string;
	    caseInsensitive: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SearchInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.runId = source["runId"];
	        this.text = source["text"];
	        this.scope = source["scope"];
	        this.mode = source["mode"];
	        this.caseInsensitive = source["caseInsensitive"];
	    }
	}
	export class SearchObjectsInput {
	    bucket: string;
	    prefix: string;
	    text: string;
	    mode: string;
	    caseInsensitive: boolean;
	    minSize: number;
	    maxSize: number;
	    since: string;
	    until: string;
	    hits: number;
	    scan: number;
	    runId: string;
	
	    static createFrom(source: any = {}) {
	        return new SearchObjectsInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.bucket = source["bucket"];
	        this.prefix = source["prefix"];
	        this.text = source["text"];
	        this.mode = source["mode"];
	        this.caseInsensitive = source["caseInsensitive"];
	        this.minSize = source["minSize"];
	        this.maxSize = source["maxSize"];
	        this.since = source["since"];
	        this.until = source["until"];
	        this.hits = source["hits"];
	        this.scan = source["scan"];
	        this.runId = source["runId"];
	    }
	}
	export class SearchSkip {
	    table: string;
	    error: string;
	
	    static createFrom(source: any = {}) {
	        return new SearchSkip(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.table = source["table"];
	        this.error = source["error"];
	    }
	}
	export class SearchResult {
	    hits: SearchHit[];
	    searched: number;
	    skipped: SearchSkip[];
	
	    static createFrom(source: any = {}) {
	        return new SearchResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.hits = this.convertValues(source["hits"], SearchHit);
	        this.searched = source["searched"];
	        this.skipped = this.convertValues(source["skipped"], SearchSkip);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class ServerFacts {
	    columns: TableColumn[];
	    rows: string[][];
	
	    static createFrom(source: any = {}) {
	        return new ServerFacts(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.columns = this.convertValues(source["columns"], TableColumn);
	        this.rows = source["rows"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ServerMetric {
	    panel: string;
	    key: string;
	    label: string;
	    kind: string;
	    unit: string;
	    value: number;
	
	    static createFrom(source: any = {}) {
	        return new ServerMetric(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.panel = source["panel"];
	        this.key = source["key"];
	        this.label = source["label"];
	        this.kind = source["kind"];
	        this.unit = source["unit"];
	        this.value = source["value"];
	    }
	}
	export class ServerMetrics {
	    metrics: ServerMetric[];
	    readAt: number;
	
	    static createFrom(source: any = {}) {
	        return new ServerMetrics(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.metrics = this.convertValues(source["metrics"], ServerMetric);
	        this.readAt = source["readAt"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Session {
	    id: string;
	    profileId: string;
	    target: string;
	    serverVersion: string;
	    readOnly: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Session(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.profileId = source["profileId"];
	        this.target = source["target"];
	        this.serverVersion = source["serverVersion"];
	        this.readOnly = source["readOnly"];
	    }
	}
	export class SetHeadersInput {
	    system: Record<string, string>;
	    meta: Record<string, string>;
	
	    static createFrom(source: any = {}) {
	        return new SetHeadersInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.system = source["system"];
	        this.meta = source["meta"];
	    }
	}
	export class SlowQueryRef {
	    runnable: string;
	    complete: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SlowQueryRef(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.runnable = source["runnable"];
	        this.complete = source["complete"];
	    }
	}
	export class SlowQueries {
	    columns: TableColumn[];
	    rows: string[][];
	    refs: SlowQueryRef[];
	
	    static createFrom(source: any = {}) {
	        return new SlowQueries(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.columns = this.convertValues(source["columns"], TableColumn);
	        this.rows = source["rows"];
	        this.refs = this.convertValues(source["refs"], SlowQueryRef);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class Snippet {
	    name: string;
	    description: string;
	    body: string;
	    engine: string;
	
	    static createFrom(source: any = {}) {
	        return new Snippet(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.description = source["description"];
	        this.body = source["body"];
	        this.engine = source["engine"];
	    }
	}
	export class SnippetInput {
	    previous: string;
	    name: string;
	    description: string;
	    body: string;
	    engine: string;
	
	    static createFrom(source: any = {}) {
	        return new SnippetInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.previous = source["previous"];
	        this.name = source["name"];
	        this.description = source["description"];
	        this.body = source["body"];
	        this.engine = source["engine"];
	    }
	}
	export class Source {
	    kind: string;
	    name: string;
	    arguments: string;
	    table: string;
	    definition: string;
	
	    static createFrom(source: any = {}) {
	        return new Source(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.name = source["name"];
	        this.arguments = source["arguments"];
	        this.table = source["table"];
	        this.definition = source["definition"];
	    }
	}
	
	export class SourceSaveInput {
	    replaces: SourceRef;
	    definition: string;
	
	    static createFrom(source: any = {}) {
	        return new SourceSaveInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.replaces = this.convertValues(source["replaces"], SourceRef);
	        this.definition = source["definition"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	export class Store {
	    id: string;
	    name: string;
	    provider: string;
	    environment: string;
	    colour: string;
	    access: string;
	    endpoint: string;
	    region: string;
	    bucket: string;
	    pathStyle: boolean;
	    auth: string;
	    accessKeyId: string;
	    tls: TLSSettings;
	    ssh: SSHSettings;
	    proxy: ProxySettings;
	    saveSecret: boolean;
	    hasSecret: boolean;
	    hasSshSecret: boolean;
	    hasProxySecret: boolean;
	    target: string;
	
	    static createFrom(source: any = {}) {
	        return new Store(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.provider = source["provider"];
	        this.environment = source["environment"];
	        this.colour = source["colour"];
	        this.access = source["access"];
	        this.endpoint = source["endpoint"];
	        this.region = source["region"];
	        this.bucket = source["bucket"];
	        this.pathStyle = source["pathStyle"];
	        this.auth = source["auth"];
	        this.accessKeyId = source["accessKeyId"];
	        this.tls = this.convertValues(source["tls"], TLSSettings);
	        this.ssh = this.convertValues(source["ssh"], SSHSettings);
	        this.proxy = this.convertValues(source["proxy"], ProxySettings);
	        this.saveSecret = source["saveSecret"];
	        this.hasSecret = source["hasSecret"];
	        this.hasSshSecret = source["hasSshSecret"];
	        this.hasProxySecret = source["hasProxySecret"];
	        this.target = source["target"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class StoreConnection {
	    sessionId: string;
	    profileId: string;
	    name: string;
	    provider: string;
	    bucket: string;
	    readOnly: boolean;
	    rules: ObjectRules;
	
	    static createFrom(source: any = {}) {
	        return new StoreConnection(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.sessionId = source["sessionId"];
	        this.profileId = source["profileId"];
	        this.name = source["name"];
	        this.provider = source["provider"];
	        this.bucket = source["bucket"];
	        this.readOnly = source["readOnly"];
	        this.rules = this.convertValues(source["rules"], ObjectRules);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class StoreInput {
	    id: string;
	    name: string;
	    provider: string;
	    environment: string;
	    colour: string;
	    access: string;
	    endpoint: string;
	    region: string;
	    bucket: string;
	    pathStyle: boolean;
	    auth: string;
	    accessKeyId: string;
	    secretKey: string;
	    tls: TLSSettings;
	    ssh: SSHSettings;
	    proxy: ProxySettings;
	    sshSecret: string;
	    proxySecret: string;
	    saveSecret: boolean;
	
	    static createFrom(source: any = {}) {
	        return new StoreInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.provider = source["provider"];
	        this.environment = source["environment"];
	        this.colour = source["colour"];
	        this.access = source["access"];
	        this.endpoint = source["endpoint"];
	        this.region = source["region"];
	        this.bucket = source["bucket"];
	        this.pathStyle = source["pathStyle"];
	        this.auth = source["auth"];
	        this.accessKeyId = source["accessKeyId"];
	        this.secretKey = source["secretKey"];
	        this.tls = this.convertValues(source["tls"], TLSSettings);
	        this.ssh = this.convertValues(source["ssh"], SSHSettings);
	        this.proxy = this.convertValues(source["proxy"], ProxySettings);
	        this.sshSecret = source["sshSecret"];
	        this.proxySecret = source["proxySecret"];
	        this.saveSecret = source["saveSecret"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class StructureDiff {
	    fields: FieldDiff[];
	    indexes: IndexDiff[];
	    foreignKeys: ForeignKeyDiff[];
	
	    static createFrom(source: any = {}) {
	        return new StructureDiff(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.fields = this.convertValues(source["fields"], FieldDiff);
	        this.indexes = this.convertValues(source["indexes"], IndexDiff);
	        this.foreignKeys = this.convertValues(source["foreignKeys"], ForeignKeyDiff);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class TableChangeInput {
	    kind: string;
	    name: string;
	    column: ColumnInput;
	    index: IndexInput;
	    key: ForeignKeyInput;
	    partition: PartitionInput;
	
	    static createFrom(source: any = {}) {
	        return new TableChangeInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.name = source["name"];
	        this.column = this.convertValues(source["column"], ColumnInput);
	        this.index = this.convertValues(source["index"], IndexInput);
	        this.key = this.convertValues(source["key"], ForeignKeyInput);
	        this.partition = this.convertValues(source["partition"], PartitionInput);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class TableCriterionInput {
	    kind: string;
	    column: string;
	    operator: string;
	    values: string[];
	    conjunction: string;
	    children: TableCriterionInput[];
	
	    static createFrom(source: any = {}) {
	        return new TableCriterionInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.column = source["column"];
	        this.operator = source["operator"];
	        this.values = source["values"];
	        this.conjunction = source["conjunction"];
	        this.children = this.convertValues(source["children"], TableCriterionInput);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class TableList {
	    columns: TableColumn[];
	    rows: string[][];
	
	    static createFrom(source: any = {}) {
	        return new TableList(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.columns = this.convertValues(source["columns"], TableColumn);
	        this.rows = source["rows"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class TableSortInput {
	    column: string;
	    descending: boolean;
	
	    static createFrom(source: any = {}) {
	        return new TableSortInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.column = source["column"];
	        this.descending = source["descending"];
	    }
	}
	export class TablePageInput {
	    database: string;
	    schema: string;
	    table: string;
	    runId: string;
	    limit: number;
	    offset: number;
	    sort: TableSortInput[];
	    filter: TableCriterionInput;
	    whole: boolean;
	    shorten: boolean;
	
	    static createFrom(source: any = {}) {
	        return new TablePageInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.table = source["table"];
	        this.runId = source["runId"];
	        this.limit = source["limit"];
	        this.offset = source["offset"];
	        this.sort = this.convertValues(source["sort"], TableSortInput);
	        this.filter = this.convertValues(source["filter"], TableCriterionInput);
	        this.whole = source["whole"];
	        this.shorten = source["shorten"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class TableRows {
	    columns: TableColumn[];
	    rows: string[][];
	    total: number;
	    limit: number;
	    offset: number;
	    statement: string;
	
	    static createFrom(source: any = {}) {
	        return new TableRows(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.columns = this.convertValues(source["columns"], TableColumn);
	        this.rows = source["rows"];
	        this.total = source["total"];
	        this.limit = source["limit"];
	        this.offset = source["offset"];
	        this.statement = source["statement"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class TableSchema {
	    name: string;
	    columns: string[];
	
	    static createFrom(source: any = {}) {
	        return new TableSchema(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.columns = source["columns"];
	    }
	}
	
	export class TableSpecInput {
	    database: string;
	    schema: string;
	    table: string;
	    columns: ColumnInput[];
	
	    static createFrom(source: any = {}) {
	        return new TableSpecInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.table = source["table"];
	        this.columns = this.convertValues(source["columns"], ColumnInput);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class TableStructure {
	    columns: TableColumn[];
	    indexes: IndexInfo[];
	    foreignKeys: ForeignKeyInfo[];
	    partitions: PartitionInfo[];
	
	    static createFrom(source: any = {}) {
	        return new TableStructure(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.columns = this.convertValues(source["columns"], TableColumn);
	        this.indexes = this.convertValues(source["indexes"], IndexInfo);
	        this.foreignKeys = this.convertValues(source["foreignKeys"], ForeignKeyInfo);
	        this.partitions = this.convertValues(source["partitions"], PartitionInfo);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class TaskRun {
	    taskId: string;
	    at: string;
	    elapsedMs: number;
	    outcome: string;
	    summary: string;
	    detail: string;
	
	    static createFrom(source: any = {}) {
	        return new TaskRun(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.taskId = source["taskId"];
	        this.at = source["at"];
	        this.elapsedMs = source["elapsedMs"];
	        this.outcome = source["outcome"];
	        this.summary = source["summary"];
	        this.detail = source["detail"];
	    }
	}
	export class TaskTarget {
	    profileId: string;
	    database: string;
	    schema: string;
	    table: string;
	
	    static createFrom(source: any = {}) {
	        return new TaskTarget(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.profileId = source["profileId"];
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.table = source["table"];
	    }
	}
	export class Task {
	    database: string;
	    schema: string;
	    id: string;
	    name: string;
	    kind: string;
	    enabled: boolean;
	    catchUp: boolean;
	    profileId: string;
	    every: string;
	    minutes: number;
	    hour: number;
	    minute: number;
	    weekday: number;
	    tables: string[];
	    withStructure: boolean;
	    withData: boolean;
	    comment: string;
	    keep: number;
	    format: string;
	    folder: string;
	    maxRows: number;
	    compress: boolean;
	    table: string;
	    right: TaskTarget;
	    nextRunAt: string;
	    lastRunAt: string;
	    running: boolean;
	    runs: TaskRun[];
	
	    static createFrom(source: any = {}) {
	        return new Task(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.id = source["id"];
	        this.name = source["name"];
	        this.kind = source["kind"];
	        this.enabled = source["enabled"];
	        this.catchUp = source["catchUp"];
	        this.profileId = source["profileId"];
	        this.every = source["every"];
	        this.minutes = source["minutes"];
	        this.hour = source["hour"];
	        this.minute = source["minute"];
	        this.weekday = source["weekday"];
	        this.tables = source["tables"];
	        this.withStructure = source["withStructure"];
	        this.withData = source["withData"];
	        this.comment = source["comment"];
	        this.keep = source["keep"];
	        this.format = source["format"];
	        this.folder = source["folder"];
	        this.maxRows = source["maxRows"];
	        this.compress = source["compress"];
	        this.table = source["table"];
	        this.right = this.convertValues(source["right"], TaskTarget);
	        this.nextRunAt = source["nextRunAt"];
	        this.lastRunAt = source["lastRunAt"];
	        this.running = source["running"];
	        this.runs = this.convertValues(source["runs"], TaskRun);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class TaskInput {
	    database: string;
	    schema: string;
	    id: string;
	    name: string;
	    kind: string;
	    enabled: boolean;
	    catchUp: boolean;
	    profileId: string;
	    every: string;
	    minutes: number;
	    hour: number;
	    minute: number;
	    weekday: number;
	    tables: string[];
	    withStructure: boolean;
	    withData: boolean;
	    comment: string;
	    keep: number;
	    format: string;
	    folder: string;
	    maxRows: number;
	    compress: boolean;
	    table: string;
	    right: TaskTarget;
	
	    static createFrom(source: any = {}) {
	        return new TaskInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.id = source["id"];
	        this.name = source["name"];
	        this.kind = source["kind"];
	        this.enabled = source["enabled"];
	        this.catchUp = source["catchUp"];
	        this.profileId = source["profileId"];
	        this.every = source["every"];
	        this.minutes = source["minutes"];
	        this.hour = source["hour"];
	        this.minute = source["minute"];
	        this.weekday = source["weekday"];
	        this.tables = source["tables"];
	        this.withStructure = source["withStructure"];
	        this.withData = source["withData"];
	        this.comment = source["comment"];
	        this.keep = source["keep"];
	        this.format = source["format"];
	        this.folder = source["folder"];
	        this.maxRows = source["maxRows"];
	        this.compress = source["compress"];
	        this.table = source["table"];
	        this.right = this.convertValues(source["right"], TaskTarget);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	export class TestResult {
	    serverVersion: string;
	    latencyMs: number;
	
	    static createFrom(source: any = {}) {
	        return new TestResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.serverVersion = source["serverVersion"];
	        this.latencyMs = source["latencyMs"];
	    }
	}
	export class ToolDumpInput {
	    database: string;
	    schema: string;
	    runId: string;
	    path: string;
	    tables: string[];
	    withStructure: boolean;
	    withData: boolean;
	    compress: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ToolDumpInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.runId = source["runId"];
	        this.path = source["path"];
	        this.tables = source["tables"];
	        this.withStructure = source["withStructure"];
	        this.withData = source["withData"];
	        this.compress = source["compress"];
	    }
	}
	export class ToolProgram {
	    name: string;
	    path: string;
	    chosen: string;
	    found: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ToolProgram(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.path = source["path"];
	        this.chosen = source["chosen"];
	        this.found = source["found"];
	    }
	}
	export class ToolRestoreInput {
	    database: string;
	    schema: string;
	    runId: string;
	    path: string;
	    tables: string[];
	    drop: boolean;
	    dryRun: boolean;
	    stopOnError: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ToolRestoreInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.database = source["database"];
	        this.schema = source["schema"];
	        this.runId = source["runId"];
	        this.path = source["path"];
	        this.tables = source["tables"];
	        this.drop = source["drop"];
	        this.dryRun = source["dryRun"];
	        this.stopOnError = source["stopOnError"];
	    }
	}
	export class ToolResult {
	    program: string;
	    path: string;
	    failed: boolean;
	    elapsedMs: number;
	    messages: TransferMessage[];
	
	    static createFrom(source: any = {}) {
	        return new ToolResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.program = source["program"];
	        this.path = source["path"];
	        this.failed = source["failed"];
	        this.elapsedMs = source["elapsedMs"];
	        this.messages = this.convertValues(source["messages"], TransferMessage);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Toolkit {
	    engine: string;
	    dump: ToolProgram;
	    restore: ToolProgram;
	    extension: string;
	    format: string;
	    splitsStructure: boolean;
	    drops: boolean;
	    dryRuns: boolean;
	    compresses: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Toolkit(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.engine = source["engine"];
	        this.dump = this.convertValues(source["dump"], ToolProgram);
	        this.restore = this.convertValues(source["restore"], ToolProgram);
	        this.extension = source["extension"];
	        this.format = source["format"];
	        this.splitsStructure = source["splitsStructure"];
	        this.drops = source["drops"];
	        this.dryRuns = source["dryRuns"];
	        this.compresses = source["compresses"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class TransferEncoding {
	    value: string;
	    label: string;
	
	    static createFrom(source: any = {}) {
	        return new TransferEncoding(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.value = source["value"];
	        this.label = source["label"];
	    }
	}
	export class TransferFile {
	    jobId: string;
	    key: string;
	    path: string;
	    size: number;
	    moved: number;
	
	    static createFrom(source: any = {}) {
	        return new TransferFile(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.jobId = source["jobId"];
	        this.key = source["key"];
	        this.path = source["path"];
	        this.size = source["size"];
	        this.moved = source["moved"];
	    }
	}
	export class TransferFormat {
	    value: string;
	    label: string;
	    extension: string;
	    delimited: boolean;
	    text: boolean;
	    reads: boolean;
	    writes: boolean;
	
	    static createFrom(source: any = {}) {
	        return new TransferFormat(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.value = source["value"];
	        this.label = source["label"];
	        this.extension = source["extension"];
	        this.delimited = source["delimited"];
	        this.text = source["text"];
	        this.reads = source["reads"];
	        this.writes = source["writes"];
	    }
	}
	export class TransferJob {
	    id: string;
	    kind: string;
	    bucket: string;
	    label: string;
	    root: string;
	    state: string;
	    files: number;
	    done: number;
	    failed: number;
	    skipped: number;
	    bytes: number;
	    moved: number;
	    counting: boolean;
	    rate: number;
	    detail: string;
	    startedAt: string;
	    endedAt: string;
	
	    static createFrom(source: any = {}) {
	        return new TransferJob(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.kind = source["kind"];
	        this.bucket = source["bucket"];
	        this.label = source["label"];
	        this.root = source["root"];
	        this.state = source["state"];
	        this.files = source["files"];
	        this.done = source["done"];
	        this.failed = source["failed"];
	        this.skipped = source["skipped"];
	        this.bytes = source["bytes"];
	        this.moved = source["moved"];
	        this.counting = source["counting"];
	        this.rate = source["rate"];
	        this.detail = source["detail"];
	        this.startedAt = source["startedAt"];
	        this.endedAt = source["endedAt"];
	    }
	}
	
	
	export class TransferReport {
	    jobs: TransferJob[];
	    files: TransferFile[];
	    active: number;
	
	    static createFrom(source: any = {}) {
	        return new TransferReport(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.jobs = this.convertValues(source["jobs"], TransferJob);
	        this.files = this.convertValues(source["files"], TransferFile);
	        this.active = source["active"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class UpdateInfo {
	    currentVersion: string;
	    latestVersion: string;
	    available: boolean;
	    platform: string;
	    releaseUrl: string;
	    command: string;
	    development: boolean;
	
	    static createFrom(source: any = {}) {
	        return new UpdateInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.currentVersion = source["currentVersion"];
	        this.latestVersion = source["latestVersion"];
	        this.available = source["available"];
	        this.platform = source["platform"];
	        this.releaseUrl = source["releaseUrl"];
	        this.command = source["command"];
	        this.development = source["development"];
	    }
	}
	export class UploadInput {
	    bucket: string;
	    prefix: string;
	    paths: string[];
	
	    static createFrom(source: any = {}) {
	        return new UploadInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.bucket = source["bucket"];
	        this.prefix = source["prefix"];
	        this.paths = source["paths"];
	    }
	}

}

