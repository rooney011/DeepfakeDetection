plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val defaultWebBaseUrl = (project.findProperty("WEB_BASE_URL") as String?)
    ?: "https://localhost:3000"

android {
    namespace = "com.deepfakedetection.callpopup"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.deepfakedetection.callpopup"
        minSdk = 29
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"

        buildConfigField("String", "DEFAULT_WEB_BASE_URL", "\"$defaultWebBaseUrl\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    testImplementation("junit:junit:4.13.2")
}
