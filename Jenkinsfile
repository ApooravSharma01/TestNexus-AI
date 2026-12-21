// Offline checks on every build. Product packs add their own stages for live targets.
pipeline {
  agent any
  options { timestamps() }
  stages {
    stage('Install') {
      steps {
        sh 'npm ci'
      }
    }
    stage('Checks') {
      steps {
        sh 'npm test'
        sh 'npm run check'
        sh 'npm run dashboard:build'
      }
    }
  }
  post {
    always {
      archiveArtifacts artifacts: 'dashboard/dist/**', allowEmptyArchive: true
    }
  }
}
