# Runs inside the SQL Server grader container. Used by the server (runner/SqlServerScript) and by
# scripts/validate-content.py, so both grade a query the same way.
#
# It starts a private server, loads the question's schema as an administrator into a new database, then runs
# the learner's query as a login that owns that database and nothing else. The container is thrown away
# afterwards. Exit codes: 3 setup failed, 4 the server did not start, 5 the query was rejected.

SQLCMD=/opt/mssql-tools18/bin/sqlcmd
SERVER="-S tcp:127.0.0.1,1433 -C -l 2"

admin() {
    "$SQLCMD" $SERVER -U sa -P "$MSSQL_SA_PASSWORD" "$@"
}

/opt/mssql/bin/sqlservr >/work/server.log 2>&1 &
i=0
until admin -Q "SELECT 1" >/dev/null 2>&1; do
    i=$((i+1))
    [ $i -ge 60 ] && { echo SQL_NOT_READY; exit 4; }
    sleep 1
done

cd /work && cp /input/setup.sql /input/solution.sql /work/ || exit 3

# A fresh password for the learner's login, known only to this container.
LP="Lp1!$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')"
cat > admin.sql <<SQL
CREATE DATABASE practice;
GO
CREATE LOGIN learner WITH PASSWORD = '$LP';
GO
USE practice;
CREATE USER learner FOR LOGIN learner;
ALTER ROLE db_owner ADD MEMBER learner;
GO
SQL
admin -b -i admin.sql >setup.log 2>&1 && admin -d practice -b -i setup.sql >>setup.log 2>&1 || {
    echo SETUP_FAILED
    cat setup.log
    exit 3
}

# env -i keeps the administrator password out of the learner's process. -X1 disables the sqlcmd commands that
# reach the shell, and -x disables $(variable) substitution. Each statement may run for 10 seconds.
env -i LC_ALL=C.UTF-8 SQLCMDPASSWORD="$LP" "$SQLCMD" $SERVER -U learner -d practice -X1 -x -b \
    -s "|" -W -h -1 -t 10 -i solution.sql >result.log 2>&1
rc=$?
echo CM_ROWS
cat result.log
[ $rc -eq 0 ] || exit 5
