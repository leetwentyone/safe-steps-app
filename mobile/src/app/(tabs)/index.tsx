import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  useAssistance,
  type AssistanceRequest,
  type AssistanceStatus,
} from '@/contexts/assistance-context';

import {
  apiRequest,
  getPublicRequestStatus,
} from '@/services/api';

import { hasPublicProfilePasscode } from '@/services/public-profile-passcode';
import { getPublicDeviceCredentials } from '@/services/public-profile-storage';
import * as Location from 'expo-location';
import { Link, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

type PublicAssistanceResponse = {
  success: boolean;
  request: {
    id: number;
    status: 'waiting';
    timeout_at: string;
    tracking_token: string;
  };
};

export default function HomeScreen() {
  const {
    publicProfileUnlocked,
    request,
    serviceEnabled,
    requestTimeoutMinutes,
    createDemoRequest,
    createLiveRequest,
    updateLiveRequestStatus,
    cancelRequest,
    markRequestTimedOut,
    resetDemo,
  } = useAssistance();

  const requestStatus = request?.status ?? 'idle';
  const isLiveRequest = Boolean(
    request && request.id !== 'SS-DEMO-001',
  );
  const [liveServiceEnabled, setLiveServiceEnabled] = useState(false);
  const [liveRequestTimeoutMinutes, setLiveRequestTimeoutMinutes] = useState(2);
  const [serviceStatusLoading, setServiceStatusLoading] = useState(true);
  const [locationPermissionGranted, setLocationPermissionGranted] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<Location.LocationObject | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [hasLocalSafetyProfile, setHasLocalSafetyProfile] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function checkSafetyProfile() {
      try {
        const [credentials, passcodeExists] = await Promise.all([
          getPublicDeviceCredentials(),
          hasPublicProfilePasscode(),
        ]);

        if (isMounted) {
          setHasLocalSafetyProfile(Boolean(credentials && passcodeExists));
        }
      } catch {
        if (isMounted) {
          setHasLocalSafetyProfile(false);
        }
      }
    }

    checkSafetyProfile();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadServiceStatus() {
      try {
        const response = await apiRequest<{
          success: boolean;
          service: {
            enabled: boolean;
            request_timeout_minutes: number;
          };
        }>('/public/service');

        if (isMounted && response.success) {
          setLiveServiceEnabled(response.service.enabled);
          setLiveRequestTimeoutMinutes(
            response.service.request_timeout_minutes,
          );
        }
      } catch (error) {
        console.error('Unable to load Safe Steps service status:', error);

        if (isMounted) {
          setLiveServiceEnabled(false);
        }
      } finally {
        if (isMounted) {
          setServiceStatusLoading(false);
        }
      }
    }

    loadServiceStatus();

    const interval = setInterval(loadServiceStatus, 5000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!request || !isLiveRequest || !request.trackingToken) {
      return;
    }

    let isMounted = true;

    const requestId = request.id;
    const trackingToken = request.trackingToken;

    async function loadRequestStatus() {
      try {
        const response = await getPublicRequestStatus(
          requestId,
          trackingToken,
        );

        if (isMounted && response.success) {
          updateLiveRequestStatus(
            response.request.status as AssistanceStatus,
            response.request.assigned_volunteer_name,
          );
        }
      } catch (error) {
        console.error('Unable to load public request status:', error);
      }
    }

    loadRequestStatus();

    const interval = setInterval(loadRequestStatus, 5000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [request?.id, request?.trackingToken, isLiveRequest]);

  const requestId = request?.id;
  const timeoutAt = request?.timeoutAt;
  const countdownActive =
    request?.status === 'waiting' && !request.timeoutEscalated;

  // Seconds left, tagged with the request they belong to. State is only set from timer
  // callbacks; until the first tick, the full timeout length is shown.
  const [countdown, setCountdown] = useState<{
    requestId: string;
    seconds: number;
  } | null>(null);

  const remainingSeconds = !countdownActive
    ? 0
    : countdown && countdown.requestId === requestId
      ? countdown.seconds
      : requestTimeoutMinutes * 60;

  useEffect(() => {
    if (!countdownActive || requestId === undefined || timeoutAt === undefined) {
      return;
    }

    const updateCountdown = () => {
      const secondsLeft = Math.max(
        0,
        Math.ceil((timeoutAt - Date.now()) / 1000),
      );

      setCountdown((previous) =>
        previous?.requestId === requestId && previous.seconds === secondsLeft
          ? previous
          : { requestId, seconds: secondsLeft },
      );

      if (secondsLeft === 0 && !isLiveRequest) {
        markRequestTimedOut();
      }
    };

    const firstTick = setTimeout(updateCountdown, 0);
    const interval = setInterval(updateCountdown, 1000);

    return () => {
      clearTimeout(firstTick);
      clearInterval(interval);
    };
  }, [requestId, timeoutAt, countdownActive, markRequestTimedOut]);

  async function getCurrentDeviceLocation(): Promise<Location.LocationObject | null> {
    setLocationLoading(true);

    try {
      const permission = await Location.requestForegroundPermissionsAsync();

      if (!permission.granted) {
        setLocationPermissionGranted(false);
        Alert.alert(
          'Location permission required',
          'Safe Steps needs access to your location so volunteers can find you. Please enable location access in your device settings.',
        );
        return null;
      }

      setLocationPermissionGranted(true);

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      setCurrentLocation(location);

      return location;
    } catch (error) {
      console.error('Unable to obtain device location:', error);

      Alert.alert(
        'Unable to get your location',
        'Please try again. If someone is in immediate danger, call 999.',
      );

      return null;
    } finally {
      setLocationLoading(false);
    }
  }

  function getLocationCoordinates(location: Location.LocationObject) {
    return {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
    };
  }

  async function submitPublicAssistanceRequest(
    location: Location.LocationObject,
    requesterName?: string,
  ): Promise<PublicAssistanceResponse> {
    const coordinates = getLocationCoordinates(location);
        const credentials = publicProfileUnlocked
      ? await getPublicDeviceCredentials()
      : null;

    return apiRequest<PublicAssistanceResponse>('/requests', {
      method: 'POST',
      token: credentials?.deviceToken,
      body: {
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        location_label: 'Current GPS Location',
        requester_name: requesterName || '',
      },
    });
  }

  function convertToLiveAssistanceRequest(
    response: PublicAssistanceResponse,
    requesterName: string,
  ): AssistanceRequest {
    return {
      id: String(response.request.id),
      trackingToken: response.request.tracking_token,
      requesterName,
      locationLabel: 'Current GPS Location',
      status: 'waiting',
      timeoutAt: new Date(`${response.request.timeout_at.replace(' ', 'T')}Z`).getTime(),
      timeoutEscalated: false,
    };
  }

  async function handleHelpPress() {
    if (serviceStatusLoading || !liveServiceEnabled) {
      Alert.alert(
        'Service unavailable',
        'Safe Steps is currently switched off. Please try again later. If someone is in immediate danger, call 999.',
      );
      return;
    }

    if (
      request &&
      !['cancelled', 'completed', 'expired'].includes(request.status)
    ) {
      return;
    }

    const location = await getCurrentDeviceLocation();

    if (!location) {
      return;
    }

    try {
      const response = await submitPublicAssistanceRequest(location);

      const liveRequest = convertToLiveAssistanceRequest(
        response,
        'Public requester',
      );

      createLiveRequest(liveRequest);

      Alert.alert(
        'Help request submitted',
        'Your request has been sent to Safe Steps. We are waiting for a volunteer to accept.',
      );
    } catch (error) {
      console.error('Unable to submit live assistance request:', error);

      Alert.alert(
        'Request failed',
        error instanceof Error
          ? `${error.message} If you are in immediate danger, call 999.`
          : 'We could not submit your request. Please try again. If you are in immediate danger, call 999.',
      );
    }
  }

  function handleCancelPress() {
    if (requestStatus === 'waiting') {
      cancelRequest();
    } else {
      resetDemo();
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.logo}>SAFE STEPS</Text>
          <Text style={styles.tagline}>
            Here when you need a helping hand.
          </Text>
        </View>

        <View style={styles.intro}>
          <Text style={styles.heading}>Need a little help?</Text>
          <Text style={styles.description}>
            Request assistance from an available Safe Steps volunteer nearby.
          </Text>
        </View>

        <View style={styles.serviceStatusCard}>
          <View
            style={[
              styles.serviceStatusDot,
              {
                backgroundColor: serviceEnabled ? '#238B57' : '#D93636',
              },
            ]}
          />

          <Text
            style={[
              styles.serviceStatusText,
              {
                color: serviceEnabled ? '#238B57' : '#D93636',
              },
            ]}
          >
            {serviceEnabled
              ? 'Safe Steps is available'
              : 'Safe Steps is currently unavailable'}
          </Text>
        </View>

        <View style={styles.helpSection}>
          <Pressable
            style={[
              styles.helpButton,
              requestStatus === 'waiting' && styles.helpButtonWaiting,
              ['accepted', 'contacted', 'completed'].includes(requestStatus) &&
                styles.helpButtonAccepted,
              requestStatus === 'expired' && styles.helpButtonExpired,
            ]}
            onPress={
              requestStatus === 'idle' ||
              requestStatus === 'cancelled' ||
              requestStatus === 'expired'
                ? handleHelpPress
                : undefined
            }
            accessibilityRole="button"
            accessibilityLabel="Request help"
          >
            <Text style={styles.helpButtonText}>
              {requestStatus === 'idle' || requestStatus === 'cancelled'
                ? 'HELP'
                : requestStatus === 'waiting'
                  ? 'REQUEST SENT'
                  : requestStatus === 'accepted'
                    ? 'ACCEPTED'
                    : requestStatus === 'contacted'
                      ? 'CONTACT MADE'
                      : requestStatus === 'expired'
                      ? 'REQUEST EXPIRED'
                      : 'COMPLETED'}
            </Text>

            <Text style={styles.helpButtonSubtext}>
              {requestStatus === 'idle' || requestStatus === 'cancelled'
                ? 'Tap here to request help'
                : requestStatus === 'waiting'
                  ? 'Waiting for a volunteer'
                  : requestStatus === 'accepted'
                    ? 'A volunteer has accepted'
                    : requestStatus === 'contacted'
                      ? 'A volunteer has contacted you'
                      : requestStatus === 'expired'
                      ? 'No volunteer accepted within the waiting period'
                      : 'Assistance has been completed'}
            </Text>
          </Pressable>
        </View>

        {hasLocalSafetyProfile && (
          <Pressable
            style={styles.profileButton}
            onPress={() => router.push('/public-profile/unlock')}
          >
            <Text style={styles.profileButtonTitle}>
              Access Your Safety Profile
            </Text>
            <Text style={styles.profileButtonDescription}>
              Unlock your saved emergency contacts using your six-digit passcode.
            </Text>
          </Pressable>
        )}

        <Pressable
          style={styles.profileButton}
          onPress={() => router.push('/public-profile/register')}
        >
          <Text style={styles.profileButtonTitle}>
            Create Your Safety Profile
          </Text>

          <Text style={styles.profileButtonDescription}>
            Optionally save up to five emergency contacts for future assistance.
          </Text>
        </Pressable>

        {request && (
          <View
            style={[
              styles.statusCard,
              requestStatus !== 'waiting' && styles.acceptedStatusCard,
            ]}
          >
            <Text
              style={[
                styles.statusTitle,
                requestStatus !== 'waiting' && styles.acceptedStatusText,
              ]}
            >
              {requestStatus === 'waiting'
                ? 'Your request has been submitted'
                : requestStatus === 'accepted'
                  ? 'A volunteer has accepted your request'
                  : requestStatus === 'contacted'
                    ? 'The volunteer has made contact'
                    : requestStatus === 'completed'
                    ? 'Assistance has been completed'
                    : requestStatus === 'expired'
                    ? 'Your request has expired'
                    : 'Your request has been cancelled'}
            </Text>

            <Text
              style={[
                styles.statusDescription,
                requestStatus !== 'waiting' && styles.acceptedStatusText,
              ]}
            >
              {requestStatus === 'waiting'
                ? request.timeoutEscalated
                ? 'No volunteer has accepted within the waiting period. The Safe Steps organiser and nominated trusted contacts are being notified.'
                : "We're waiting for a volunteer to accept your request."
                : requestStatus === 'accepted'
                  ? `${request.assignedVolunteerName} has accepted your request. They will contact you shortly.`
                  : requestStatus === 'contacted'
                    ? 'The volunteer has marked that they have made contact with you.'
                    : requestStatus === 'completed'
                    ? 'The volunteer has marked this assistance request as completed.'
                    : requestStatus === 'expired'
                    ? 'No volunteer accepted your request within the waiting period. If you still need help, please submit a new request.'
                    : 'Your assistance request has been cancelled. If you still need help, you can submit a new request when the service is available.'}
            </Text>

            {requestStatus === 'waiting' && (
              <View style={styles.countdownContainer}>
                <Text style={styles.countdownLabel}>
                  TIME REMAINING
                </Text>

                <Text style={styles.countdownTime}>
                  {Math.floor(remainingSeconds / 60)
                    .toString()
                    .padStart(2, '0')}
                  :
                  {(remainingSeconds % 60)
                    .toString()
                    .padStart(2, '0')}
                </Text>

                <Text style={styles.countdownHint}>
                  We are waiting for a volunteer to accept your request.
                </Text>
              </View>
            )}

            {requestStatus === 'waiting' && (
              <Pressable
                onPress={handleCancelPress}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>
                  Cancel request
                </Text>
              </Pressable>
            )}

            <Pressable
              onPress={resetDemo}
              style={styles.cancelButton}
            >
              <Text style={styles.cancelButtonText}>Reset demo</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.emergencyCard}>
          <Text style={styles.emergencyTitle}>In an emergency?</Text>
          <Text style={styles.emergencyText}>
            Safe Steps is not an emergency service. If you are in immediate
            danger or need urgent medical assistance, please call 999.
          </Text>
        </View>

        <Text style={styles.footer}>
          Safe Steps · Community support
        </Text>
        <Link href="/staff-login" style={styles.staffLoginLink}>
          Volunteer / Staff Login
        </Link>

        <Link href="/organiser-login" style={styles.staffLoginLink}>
          Organiser Login
        </Link>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 30,
    alignItems: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: 42,
  },
  logo: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: 2,
    color: '#173B57',
  },
  tagline: {
    fontSize: 14,
    color: '#526575',
    marginTop: 8,
  },
  intro: {
    alignItems: 'center',
    marginBottom: 32,
  },
  heading: {
    fontSize: 26,
    fontWeight: '700',
    color: '#173B57',
    textAlign: 'center',
  },
  description: {
    fontSize: 16,
    lineHeight: 24,
    color: '#526575',
    textAlign: 'center',
    marginTop: 12,
  },
  serviceStatusCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  serviceStatusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 10,
  },
  serviceStatusText: {
    fontSize: 14,
    fontWeight: '700',
  },
  helpSection: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 28,
  },
  helpButton: {
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: '#f7d812',
    color: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
  },
  helpButtonWaiting: {
    backgroundColor: '#fce46a',
  },
  helpButtonAccepted: {
    backgroundColor: '#5fc11e',
    color: '#ffffff',
  },
  helpButtonExpired: {
    backgroundColor: '#a00303',
  },
  helpButtonText: {
    color: '#000000',
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: 2,
  },
  helpButtonSubtext: {
    color: '#000000',
    fontSize: 13,
    marginTop: 8,
    textAlign: 'center',
  },
  statusCard: {
    width: '100%',
    backgroundColor: '#FFF4DC',
    borderRadius: 14,
    padding: 18,
    marginBottom: 24,
    alignItems: 'center',
  },
  acceptedStatusCard: {
    backgroundColor: '#E5F5EC',
  },
  statusTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#80530C',
    textAlign: 'center',
  },
  acceptedStatusText: {
    color: '#176B40',
  },
  statusDescription: {
    fontSize: 14,
    lineHeight: 21,
    color: '#80530C',
    textAlign: 'center',
    marginTop: 8,
  },
  countdownContainer: {
    width: '100%',
    alignItems: 'center',
    marginTop: 20,
    padding: 15,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
  },
  countdownLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#80530C',
    letterSpacing: 1,
  },
  countdownTime: {
    fontSize: 36,
    fontWeight: '800',
    color: '#D99A24',
    marginTop: 5,
    marginBottom: 5,
  },
  countdownHint: {
    fontSize: 12,
    color: '#526575',
    textAlign: 'center',
  },
  cancelButton: {
    marginTop: 14,
    padding: 10,
  },
  cancelButtonText: {
    color: '#80530C',
    fontSize: 15,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  emergencyCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 18,
    borderLeftWidth: 4,
    borderLeftColor: '#D93636',
  },
  emergencyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#B52B2B',
    marginBottom: 8,
  },
  emergencyText: {
    fontSize: 14,
    lineHeight: 22,
    color: '#526575',
  },
  footer: {
    fontSize: 12,
    color: '#8795A1',
    marginTop: 28,
  },
  staffLoginLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#245B83',
    marginTop: 14,
    textDecorationLine: 'underline',
  },
    profileButton: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#333333',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    marginBottom: 28,
  },
  profileButtonTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
    textAlign: 'center',
  },
  profileButtonDescription: {
    fontSize: 13,
    lineHeight: 19,
    color: '#333333',
    textAlign: 'center',
    marginTop: 6,
  },
});
