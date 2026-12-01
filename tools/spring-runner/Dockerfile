# Offline runner image for spring-mockmvc grading.
#
# Build with tools/spring-runner/build-images.ps1 (or build-images.sh). The script resolves the
# Maven dependencies on the host and stages them next to this file, so the image build and every
# grading run need no network:
#   lib/   all jars of one harness (tools/spring-grader or tools/spring-grader-security)
#   src/   the harness's GraderApplication plus the CmSpringDriver driver
#
# Learner code is compiled and run with: -cp /opt/spring/harness:/opt/spring/lib/*
FROM eclipse-temurin:21

COPY lib/ /opt/spring/lib/
COPY src/ /opt/spring/src/
RUN find /opt/spring/src -name '*.java' > /tmp/sources.txt \
 && mkdir -p /opt/spring/harness \
 && javac -d /opt/spring/harness -cp '/opt/spring/lib/*' @/tmp/sources.txt \
 && rm -rf /opt/spring/src /tmp/sources.txt
